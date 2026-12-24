// Motor piloto — projeção mensal recorrente para 2027; não é apuração fiscal.
export const VERSION='0.1.0-piloto';
export const PARAMS={cbs:10.5,ibs:0.1,healthReduction:60,irpfReference:2026,rgpsCeiling:8475.55,fr:0.28};
export const labels={publico:'Servidor estatutário',clt:'CLT',pf:'Autônomo PF',pj:'Pessoa jurídica',coop:'Cooperado'};
export const annexes={III:[[180000,.06,0],[360000,.112,9360],[720000,.135,17640],[1800000,.16,35640],[3600000,.21,125640],[4800000,.33,648000]],V:[[180000,.155,0],[360000,.18,4500],[720000,.195,9900],[1800000,.205,17100],[3600000,.23,62100],[4800000,.305,540000]]};
export const num=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
export const irpf=(gross,deduct=0)=>{let base=Math.max(0,gross-Math.max(deduct,607.2)),t=base<=2428.8?0:base<=2826.65?base*.075-182.16:base<=3751.05?base*.15-394.16:base<=4664.68?base*.225-675.49:base*.275-908.73;return Math.round(100*Math.max(0,t-(gross<=5000?Math.min(t,312.89):gross<=7350?Math.max(0,978.62-.133145*gross):0)))/100;};
export function das(rbt,monthly,a){if(!rbt||rbt>4800000)return null;let [_,rate,ded]=annexes[a].find(x=>rbt<=x[0]);return monthly*(rbt*rate-ded)/rbt}
export function presume(monthly,special=0){let q=monthly*3,ex=Math.max(0,q-1250000),weighted=q+ex*.1,bi=weighted*(.32*(1-special)+.08*special),bc=weighted*(.32*(1-special)+.12*special);return {IRPJ:bi*.15/3,'Adicional IRPJ':Math.max(0,bi-60000)*.1/3,CSLL:bc*.09/3}}
export function calculate(d){
 const issues=[],opportunities=[],rows=[],missing=new Set(),p={...PARAMS,...d.params};
 const add=(label,amount)=>{if(Number.isFinite(amount)&&amount>=0)rows.push({label,amount})};
 const miss=x=>missing.add(x);
 let total=0,pf=0,pfService=0,cooperative=0,pj=0,clt=0,rgpsSources=0,rppsSources=0;
 const indirect=(base,eligible,credit)=>Math.max(0,base*(p.cbs+p.ibs)/100*(eligible?.4:1)-(credit||0));
 for(const [i,s] of d.sources.entries()){
  const v=num(s.amount);if(v===null){miss('Valor da fonte '+(i+1));continue}
  total+=v;
  if(s.type==='pj')pj+=v;else pf+=v;
  if(s.type==='pf')pfService+=v;if(s.type==='coop')cooperative+=v;if(s.type==='clt')clt+=v;
  if(s.type!=='pj'){if(s.pension==='rgps')rgpsSources++;if(s.pension==='rpps')rppsSources++;if(s.pension==='')miss('Regime previdenciário da fonte '+(i+1))}
 }
 if(d.compliance==='sim'){
   issues.push('Receita profissional informada como pendente de regularização: verificar documentação e declarações.');
   let extra=num(d.extra);if(extra===null||!d.included)miss('Valor/natureza da receita pendente');
   else if(d.included==='nao'){if(d.extraType==='pf'){total+=extra;pf+=extra;pfService+=extra}else if(d.extraType==='pj'){total+=extra;pj+=extra}else miss('Titularidade da receita adicional')}
 }else if(d.compliance==='nao'){}else miss('Informação de conformidade');
 let deduction=num(d.pfDeduction),pension=num(d.pensionAmount),pro=num(d.prolabore);
 if(pj&&pro===null)miss('Pró-labore');if(pj&&num(d.dividends)===null)miss('Distribuição de lucros / altas rendas');
 const taxable=pf+(pj?pro||0:0);if(taxable){if(deduction===null)miss('Deduções da PF');add('IRPF consolidado (estimativa)',irpf(Math.max(0,taxable),deduction||0))}
 if(taxable){if(pension===null)miss('Contribuições pessoais RGPS/RPPS');else add('Previdência pessoal informada',pension)}
 if(rgpsSources>1)opportunities.push('Múltiplos vínculos RGPS: conferir teto por competência e eventual restituição.');if(rppsSources&&rgpsSources)issues.push('RGPS e RPPS exigem apurações próprias; não somar os tetos.');
 const iss=num(d.iss);if(pfService){if(iss===null)miss('ISS da atividade PF');else add('ISS PF (valor informado)',iss);
 if(d.pfRegular==='sim'){if(!d.healthEligible)miss('Elegibilidade dos serviços PF');else {let credit=num(d.pfCredit);if(credit===null)miss('Créditos PF');add('IBS/CBS PF (projeção)',indirect(pfService,d.healthEligible==='sim',credit))}}
 else if(d.pfRegular!=='nao')miss('Enquadramento PF no regime regular IBS/CBS');
 }
 if(cooperative){if(d.coopEligible==='sim')add('IBS/CBS cooperado (hipótese elegível)',0);else{miss(d.coopEligible==='nao'?'IBS/CBS do cooperado sem alíquota zero — não modelado nesta versão':'Regime e elegibilidade cooperativa');opportunities.push('Confirmar opção da cooperativa, vínculo associativo e operação elegível à alíquota zero.')} }
 let annex=null;
 if(pj){
  let rbt=num(d.rbt),pay=num(d.payroll),pjIss=num(d.pjIss),credit=num(d.pjCredit),employer=num(d.employer);
  if(d.regime==='simples'||d.regime==='hibrido'){
   if(!rbt||pay===null)miss('RBT12 e folha/encargos dos últimos 12 meses');else{
   annex=pay/rbt>=.28?'III':'V';let val=das(rbt,pj,annex);
   if(val===null)miss('Limite do Simples Nacional');else if(d.regime==='simples'){add('DAS ('+annex+')',val);if(rbt>3600000){miss('ISS fora do DAS / sublimite');}}
   else{const share=num(d.hybridShare);if(d.hybridOption!=='sim'||share===null||share>100)miss('Opção híbrida e parcela CBS/IBS do DAS');else{add('DAS remanescente ('+annex+')',val*(1-share/100));if(!d.pjEligible)miss('Elegibilidade dos serviços PJ');else{if(credit===null)miss('Créditos PJ');add('IBS/CBS PJ (projeção)',indirect(pj,d.pjEligible==='sim',credit))}if(rbt>3600000)miss('ISS fora do DAS / sublimite')}}
   if(annex==='V')opportunities.push('Revisar o Fator R e a folha efetiva, sem alterar artificialmente a remuneração.');}
  }else if(d.regime==='presumido'){
    let sp=0;if(d.hospital==='sim'){if(num(d.hospitalShare)===null||num(d.hospitalShare)>100)miss('Percentual de receita hospitalar elegível');else sp=num(d.hospitalShare)/100;}else if(d.hospital!=='nao')miss('Elegibilidade à equiparação hospitalar');
    for(const [k,v] of Object.entries(presume(pj,sp)))add(k,v);
    if(pjIss===null)miss('ISS PJ');else add('ISS PJ (valor informado)',pjIss);
    if(employer===null)miss('Encargos previdenciários patronais');else add('Previdência patronal informada',employer);
    if(!d.pjEligible)miss('Elegibilidade dos serviços PJ');else{if(credit===null)miss('Créditos PJ');add('IBS/CBS PJ (projeção)',indirect(pj,d.pjEligible==='sim',credit))}
    opportunities.push('Revisar natureza dos procedimentos e requisitos da equiparação hospitalar.');
  }else if(d.regime==='real')miss('Lucro Real / outro regime — não modelado nesta versão');else miss('Regime tributário PJ');
  if(num(d.dividends)>0){miss('Tributação de dividendos e altas rendas — validação individual');opportunities.push('Revisar distribuição de lucros e tributação de altas rendas.')}
  }
 if(taxable*12+(pj?(num(d.dividends)||0)*12:0)>600000)miss('IRPF mínimo de altas rendas — validação individual');
 if(pfService)opportunities.push('Validar Livro Caixa, ISS local, Receita Saúde e enquadramento no IBS/CBS.');
 if(pj)opportunities.push('Comparar regimes e contratos após confirmar viabilidade jurídica e dados.');
 if(d.compliance==='sim')opportunities.push('Revisar e regularizar recebimentos pendentes sem duplicar receitas.');
 const tax=rows.reduce((s,r)=>s+r.amount,0);
 const health=d.compliance==='sim'?'Revisão':d.compliance==='nao'?(missing.size?'Informação insuficiente':'Sem indício informado'):'Informação insuficiente';
 return {total,tax,rows,missing:[...missing],issues,opportunities:[...new Set(opportunities)],health,annex,partial:missing.size>0,projection:tax*12,rate:total?tax/total*100:0};
}
