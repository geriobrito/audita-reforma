/** "O que fazer" dos achados e avisos da NFS-e, com os mesmos critérios dos da NF-e. */

/** Ações dos avisos: só pedem conferência ou confirmação, nunca correção. */
export const NFSE_NOTICE_ACTIONS = {
  unknownLayout:
    "Confira a versão do leiaute no XML e, à mão, o IBS e a CBS da nota.",
  simples:
    "Confirme com o contador do prestador como o IBS e a CBS são apurados nesse regime.",
  unknownRegime: "Confirme com o prestador se ele é optante pelo Simples Nacional ou MEI.",
  invalidCompetence:
    "Confira a data de competência no XML autorizado: é ela que define a alíquota.",
  outOfPeriod: "Confira a data de competência e, à mão, o IBS e a CBS da nota.",
  transcribed:
    "Confira o IBS e a CBS na nota original, emitida no sistema da prefeitura.",
  specialStatus: "Confira à mão o IBS e a CBS com a decisão ou o ato que deu origem à nota.",
  otherIssuer:
    "Confirme com o tomador ou o intermediário por que a nota foi emitida por ele e confira os valores à mão.",
  govPurchase:
    "Confira com o ente comprador a alíquota, o redutor e o destino do IBS e da CBS.",
  adjustmentNote: "Compare os valores com os da nota original.",
  specialService:
    "Confira à mão a base, os redutores e a alíquota previstos para esse tipo de operação.",
  divergentTables:
    "Confirme se a operação deve ir na NFS-e ou na DeRE: as tabelas oficiais divergem sobre esse código.",
  unrecognizedTags:
    "Confira com o responsável pelo sistema emissor o nome e a posição dessas tags no XML.",
} as const;

