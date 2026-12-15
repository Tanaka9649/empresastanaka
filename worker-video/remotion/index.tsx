import React from "react";
import { Composition, registerRoot } from "remotion";
import { VideoEsteira, type Props } from "./Video";

const padrao: Props = {
  modo: "principal",
  fonte: "",
  inicio: 0,
  duracao: 10,
  palavras: [],
  destaques: [],
  broll: [],
  tituloCapa: "Título",
  estilo: { cor: "#3DFF2E", corTexto: "#FFFFFF", fundo: "#0A0A0F", logoUrl: null, legendaPos: "baixo", cta: "Siga para mais", barraProgresso: true, zoom: true, reactLayout: "empilhado" },
};

const Root: React.FC = () => (
  <Composition
    id="Esteira"
    component={VideoEsteira}
    fps={30}
    width={1080}
    height={1920}
    durationInFrames={300}
    defaultProps={padrao}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.max(30, Math.round(props.duracao * 30)) })}
  />
);

registerRoot(Root);
