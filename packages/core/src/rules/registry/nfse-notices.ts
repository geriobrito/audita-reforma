import { REGIMES, agreed, from, gap } from "./refs.js";
import type { NoticeEntry } from "./types.js";
import type { EntryPeriodId } from "./windows.js";

type Notice = NoticeEntry<EntryPeriodId>;

/** Todo aviso da NFS-e: não soma no impacto, não faz conta e, salvo indicação, vale em toda data. */
const notice = (
  entry: Omit<Notice, "document" | "outcome" | "impact" | "calculation" | "validity"> &
    Partial<Pick<Notice, "outcome" | "validity">>,
): Notice => ({
  document: "NFS-e",
  outcome: "unchecked",
  impact: "notSummed",
  calculation: null,
  validity: agreed("always", "dCompet"),
  ...entry,
});

/** Motivos para a nota inteira ficar sem conferência (scope.ts). */
const SCOPE_NOTICES = {
  "NFSE.layout": notice({
    title: "Versão do leiaute diferente da 1.01 e da 1.02",
    regimes: REGIMES.all,
    requiredContext: [],
    sources: [from("nfseAnnexI", "leiautes 1.01 e 1.02")],
    fields: ["versao"],
    action: "unknownLayout",
  }),
  "NFSE.mei": notice({
    title: "Prestador MEI",
    regimes: REGIMES.mei,
    requiredContext: ["opSimpNac ou cStat"],
    sources: [
      from("lc214", "art. 41, § 2º"),
      gap("não há fonte oficial que diga como o MEI destaca o IBS e a CBS por nota"),
    ],
    fields: ["opSimpNac"],
    action: "simples",
  }),
  "NFSE.simples": notice({
    title: "Prestador ME ou EPP optante pelo Simples Nacional",
    regimes: REGIMES.simples,
    requiredContext: ["opSimpNac"],
    sources: [
      from("lc214", "art. 41, § 2º"),
      from("nfseSchedule", "Release 4, prevista e ainda fora de produção"),
    ],
    fields: ["opSimpNac"],
    action: "simples",
  }),
  "NFSE.invalidRegime": notice({
    title: "Regime do prestador ausente ou inválido",
    regimes: REGIMES.all,
    requiredContext: [],
    sources: [from("nfseAnnexI", "campo opSimpNac")],
    fields: ["opSimpNac"],
    action: "unknownRegime",
  }),
  "NFSE.regimeConflict": notice({
    title: "Regime declarado na nota diferente do confirmado pelo usuário",
    regimes: REGIMES.all,
    requiredContext: ["opSimpNac ou cStat"],
    sources: [from("nfseAnnexI", "campos opSimpNac e cStat")],
    fields: ["opSimpNac"],
    outcome: "warning",
    action: "regimeConflict",
  }),
  "NFSE.invalidCompetence": notice({
    title: "Data de competência ausente ou inválida",
    regimes: REGIMES.all,
    requiredContext: [],
    sources: [from("jointAct12", "art. 27, § 1º")],
    validity: agreed(["withoutDate"], "dCompet"),
    fields: ["dCompet"],
    action: "invalidCompetence",
  }),
  "NFSE.competenceBefore2026": notice({
    title: "Competência anterior às alíquotas de IBS e CBS",
    regimes: REGIMES.all,
    requiredContext: ["dCompet"],
    sources: [from("lc214", "arts. 343 e 346")],
    validity: agreed(["beforeLaw"], "dCompet"),
    fields: ["dCompet"],
    action: "outOfPeriod",
  }),
  "NFSE.competenceAfter2026": notice({
    title: "Competência posterior a 2026",
    regimes: REGIMES.all,
    requiredContext: ["dCompet"],
    sources: [gap("é um limite desta versão da ferramenta, e não uma regra oficial")],
    validity: agreed(["since2027"], "dCompet"),
    fields: ["dCompet"],
    action: "outOfPeriod",
  }),
  "NFSE.emissionType": notice({
    title: "Nota transcrita do leiaute da prefeitura, ou tipo de emissão inválido",
    regimes: REGIMES.all,
    requiredContext: [],
    sources: [from("nfseAnnexI", "campo tpEmis")],
    fields: ["tpEmis"],
    action: "transcribed",
  }),
  "NFSE.status": notice({
    title: "Nota de decisão judicial, avulsa ou com situação inválida",
    regimes: REGIMES.all,
    requiredContext: [],
    sources: [from("nfseAnnexI", "campo cStat")],
    fields: ["cStat"],
    action: "specialStatus",
  }),
  "NFSE.issuerRole": notice({
    title: "Nota emitida pelo tomador ou intermediário, ou emitente inválido",
    regimes: REGIMES.all,
    requiredContext: [],
    sources: [from("nfseAnnexI", "campo tpEmit")],
    fields: ["tpEmit"],
    action: "otherIssuer",
  }),
  "NFSE.adjustmentNote": notice({
    title: "Nota de crédito ou de débito, que depende da nota original",
    regimes: REGIMES.all,
    requiredContext: ["finNFSe"],
    sources: [from("nfseReformDocuments", "NT 009, campo finNFSe")],
    fields: ["finNFSe"],
    action: "adjustmentNote",
  }),
  "NFSE.invalidPurpose": notice({
    title: "Finalidade ausente ou inválida",
    regimes: REGIMES.all,
    requiredContext: [],
    sources: [from("nfseAnnexI", "campo finNFSe")],
    fields: ["finNFSe"],
    action: "adjustmentNote",
  }),
  "NFSE.govPurchase": notice({
    title: "Compra governamental, com redutor e destinação próprios",
    regimes: REGIMES.all,
    requiredContext: ["tpEnteGov ou pRedutor"],
    sources: [from("lc214", "arts. 472 e 473")],
    fields: ["tpEnteGov"],
    action: "govPurchase",
  }),
  "NFSE.realEstate": notice({
    title: "Operação com imóvel (99.03), com redutores que o XML não traz por completo",
    regimes: REGIMES.all,
    requiredContext: ["cTribNac"],
    sources: [from("lc214", "arts. 258, 259 e 260")],
    fields: ["cTribNac"],
    action: "specialService",
  }),
  "NFSE.condominium": notice({
    title: "Condomínio (99.05), com regime próprio",
    regimes: REGIMES.all,
    requiredContext: ["cTribNac"],
    sources: [from("lc214", "art. 26, § 2º")],
    fields: ["cTribNac"],
    action: "specialService",
  }),
  "NFSE.divergentTables": notice({
    title: "cClassTrib em que as tabelas oficiais divergem",
    regimes: REGIMES.all,
    requiredContext: ["cClassTrib"],
    sources: [
      from("nfseReformDocuments", "Anexo VIII, códigos 011001 e 011005"),
      from("classTribTable", "indicador de uso na NFS-e"),
      gap("nenhuma fonte oficial diz qual das duas tabelas prevalece"),
    ],
    fields: ["cClassTrib"],
    action: "divergentTables",
  }),
  "NFSE.realEstateLease": notice({
    title: "Locação de imóvel com alíquota própria (cClassTrib 221001)",
    regimes: REGIMES.all,
    requiredContext: ["cClassTrib"],
    sources: [from("lc214", "art. 487, § 2º")],
    fields: ["cClassTrib"],
    action: "specialService",
  }),
} as const;

/** Notas dentro do escopo: regime regular, competência de 2026. */
const inScope = (entry: Omit<Parameters<typeof notice>[0], "regimes" | "validity">): Notice =>
  notice({ ...entry, regimes: REGIMES.regular, validity: agreed(["testYear"], "dCompet") });

/** Falta do destaque com exigência incerta, depois do início da obrigação (cr101.ts). */
const uncertainRequirement = (
  entry: Omit<Parameters<typeof notice>[0], "regimes" | "validity" | "fields">,
): Notice =>
  notice({
    ...entry,
    regimes: REGIMES.regular,
    validity: agreed(["nfseCheckedObligation"], "dCompet"),
    fields: ["IBSCBS"],
  });

const REQUIREMENT_NOTICES = {
  "NFSE.beforeMandatoryDate": notice({
    title: "Falta do destaque antes do início da obrigação",
    regimes: REGIMES.regular,
    requiredContext: ["dCompet"],
    sources: [from("jointAct4", 'art. 1º, III, "d"')],
    validity: agreed(["beforeNfseObligation"], "dCompet"),
    fields: ["IBSCBS"],
    action: "beforeMandatoryDate",
  }),
  "NFSE.testEnvironment": uncertainRequirement({
    title: "Falta do destaque em nota que não é de produção",
    requiredContext: [],
    sources: [from("nfseNotice1029", "item 4")],
    action: "testEnvironment",
  }),
  "NFSE.invalidServiceCode": uncertainRequirement({
    title: "Falta do destaque sem código de serviço que defina a data da obrigação",
    requiredContext: [],
    sources: [from("nfseAnnexI", "campo cTribNac")],
    action: "invalidServiceCode",
  }),
  "NFSE.laterService": uncertainRequirement({
    title: "Falta do destaque em serviço com obrigação a partir de 2027",
    requiredContext: ["cTribNac"],
    sources: [
      from("jointAct7", 'nova redação do art. 1º, III, "b", "c" e "h", do Ato nº 4'),
      from("jointAct27", 'nova redação do art. 1º, III, "e" a "g", do Ato nº 4'),
    ],
    action: "laterService",
  }),
  "NFSE.specificRegime": uncertainRequirement({
    title: "Falta do destaque em serviço que pode ser registrado na DeRE",
    requiredContext: ["cTribNac"],
    sources: [from("jointAct12", "arts. 161 a 163")],
    action: "specificRegime",
  }),
  "NFSE.digitalPlatform": uncertainRequirement({
    title: "Falta do destaque em serviço que pode ter plataforma digital",
    requiredContext: ["cTribNac ou interm"],
    sources: [from("jointAct7", 'nova redação do art. 1º, III, "a", do Ato nº 4')],
    action: "digitalPlatform",
  }),
  "NFSE.individualIssuer": uncertainRequirement({
    title: "Falta do destaque com emitente sem CNPJ válido, que pode ser nanoempreendedor",
    requiredContext: [],
    sources: [from("lc214", "art. 26, IV")],
    action: "individualIssuer",
  }),
} as const;

/** Valores e base que a nota sozinha não permite conferir (taxes.ts, base.ts e index.ts). */
const CALCULATION_NOTICES = {
  "NFSE.specificRegimeRate": inScope({
    title: "Alíquota diferente da de 2026 em cClassTrib de regime específico",
    requiredContext: ["cClassTrib", "tpAmb"],
    sources: [
      from("lc214", 'arts. 343, 346 e 348, III, "b"'),
      from("classTribTable", "tipo de alíquota"),
    ],
    fields: ["pIBSUF", "pIBSMun", "pCBS"],
    outcome: "warning",
    action: "unexpectedRate",
  }),
  "NFSE.nominalRate": inScope({
    title: "Alíquota diferente da padrão, fora de produção ou em cClassTrib de alíquota fixa",
    requiredContext: ["cClassTrib", "tpAmb"],
    sources: [
      from("lc214", "arts. 343 e 346"),
      from("classTribTable", "tipo de alíquota"),
      gap("a tabela oficial não traz a alíquota dos códigos que não usam a padrão"),
    ],
    fields: ["pIBSUF", "pIBSMun", "pCBS"],
    action: "unexpectedRate",
  }),
  "NFSE.untaxedValue": inScope({
    title: "Valores de IBS ou CBS com CST sem tributação",
    requiredContext: ["CST"],
    sources: [from("cstTable", "indicador de gIBSCBS")],
    fields: ["gIBSCBS"],
    outcome: "warning",
    action: "untaxedValue",
  }),
  "NFSE.presumedCredit": inScope({
    title: "Crédito presumido, que esta versão não confere na NFS-e",
    requiredContext: ["cCredPres"],
    sources: [from("credPresTable", "lista de códigos")],
    fields: ["cCredPres"],
    action: "presumedCredit",
  }),
  "NFSE.creditOperation": inScope({
    title: "Transferência, ajuste ou estorno de crédito, que esta versão não confere na NFS-e",
    requiredContext: ["CST ou cClassTrib"],
    sources: [
      from("cstTable", "indicadores de gTransfCred e gAjusteCompet"),
      from("classTribTable", "indicador de gEstornoCred"),
    ],
    fields: ["cClassTrib"],
    action: "creditOperation",
  }),
  "NFSE.regularTaxation": inScope({
    title: "Tributação regular informada à parte, que esta versão não confere na NFS-e",
    requiredContext: ["cClassTrib ou gTribRegular"],
    sources: [from("nfseAnnexI", "grupo gTribRegular, regras E0964 e E0965")],
    fields: ["gTribRegular"],
    action: "regularTaxation",
  }),
  "NFSE.deferral": inScope({
    title: "Diferimento sem percentual oficial para comparar",
    requiredContext: ["CST ou gDif"],
    sources: [
      from("cstTable", "indicador de diferimento"),
      gap("as tabelas oficiais não trazem o percentual de diferimento"),
    ],
    fields: ["pDif"],
    action: "deferral",
  }),
  "NFSE.freeTradeZone": inScope({
    title: "CBS de operação com a Zona Franca de Manaus ou área de livre comércio",
    requiredContext: ["indZFMALC"],
    sources: [from("lc214", "arts. 451 e 466")],
    fields: ["indZFMALC"],
    relatedTo: ["NFSE.unrecognizedTags"],
    action: "freeTradeZone",
  }),
  "NFSE.baseAdjustment": inScope({
    title: "Ajuste da base que depende de documentos de terceiros",
    requiredContext: ["documentos do ajuste"],
    sources: [from("jointAct12", "arts. 36 a 38")],
    fields: ["vBC"],
    action: "baseAdjustment",
  }),
  "NFSE.missingIss": inScope({
    title: "ISS ausente, embora a lei mande excluí-lo da base",
    requiredContext: ["vISSQN"],
    sources: [from("lc214", "art. 12, § 2º, V")],
    fields: ["vBC"],
    action: "missingIss",
  }),
  "NFSE.pisCofins": inScope({
    title: "PIS e COFINS ausentes ou ambíguos, embora a lei mande excluí-los da base",
    requiredContext: ["piscofins", "tpRetPisCofins"],
    sources: [
      from("lc214", "art. 12, § 2º, V"),
      from("nfseReformDocuments", "NT 007, valores retidos"),
    ],
    fields: ["vBC"],
    action: "pisCofins",
  }),
  "NFSE.negativeBase": inScope({
    title: "Descontos e tributos maiores que o valor do serviço",
    requiredContext: ["vServ"],
    sources: [from("lc214", "art. 12, § 2º")],
    fields: ["vBC"],
    outcome: "warning",
    action: "negativeBase",
  }),
  "NFSE.pisCofinsConflict": inScope({
    title: "PIS e COFINS da nota diferentes do confirmado pelo usuário",
    requiredContext: ["piscofins"],
    sources: [
      from("lc214", "art. 12, § 2º, V"),
      from("nfseReformDocuments", "NT 007, vPis e vCofins são os valores devidos"),
    ],
    fields: ["vBC"],
    outcome: "warning",
    action: "pisCofinsConflict",
  }),
  "NFSE.partialNbsList": inScope({
    title: "NBS fora de uma lista da lei que é incompleta",
    requiredContext: ["cClassTrib", "cNBS"],
    sources: [
      from("lc214", "arts. 129, 138, 139 e 142 e Anexos II, IX, X e XI"),
      from("classTribTable", "linhas 200028, 200038, 200039, 200043 e 200044"),
      gap("a lei não informa a NBS de parte dos itens desses anexos"),
    ],
    fields: ["cNBS"],
    action: "uncheckedNbs",
  }),
  "NFSE.disputedNbs": inScope({
    title: "cClassTrib 200029 (saúde) com NBS em que as fontes oficiais divergem",
    requiredContext: ["cClassTrib", "cNBS"],
    sources: [
      from("lc214", "art. 130 e Anexo III, que não traz 1.2201.11.00 nem 1.2303.00.00"),
      from("classTribTable", "linha do cClassTrib 200029"),
      gap(
        "o Anexo VIII da NFS-e liga 1.2201.11.00 (creche) e 1.2303.00.00 (vulnerabilidade social) ao 200029; ele é preliminar e não é fonte de regra, mas nenhuma fonte com força de regra resolve a divergência com o Anexo III da lei",
      ),
    ],
    fields: ["cNBS"],
    action: "uncheckedNbs",
  }),
  "NFSE.unrecognizedTags": inScope({
    title: "Tag que os leiautes 1.01 e 1.02 não preveem nos grupos de IBS e CBS",
    requiredContext: [],
    sources: [
      from("nfseAnnexI", "leiautes 1.01 e 1.02"),
      from("nfseSchema101", "grupos IBSCBS"),
      from("nfseSchema102", "grupos IBSCBS"),
    ],
    fields: ["naoReconhecido"],
    action: "unrecognizedTags",
  }),
} as const;

/** Avisos da NFS-e. O texto da citação que vai ao relatório fica em nfse-citations.ts. */
export const NFSE_NOTICES = {
  ...SCOPE_NOTICES,
  ...REQUIREMENT_NOTICES,
  ...CALCULATION_NOTICES,
} as const satisfies Readonly<Record<`NFSE.${string}`, Notice>>;

export type NfseNoticeId = keyof typeof NFSE_NOTICES;
