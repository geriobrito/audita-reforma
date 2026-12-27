import {
  buildCr001LegalBasis,
  buildCr002LegalBasis,
  buildCr003LegalBasis,
  buildCr004LegalBasis,
  buildCr005LegalBasis,
  buildCr006LegalBasis,
  buildCr007LegalBasis,
  buildCr101LegalBasis,
  buildCr102LegalBasis,
  buildCr103LegalBasis,
  buildCr104LegalBasis,
  buildCr105LegalBasis,
  buildCr106LegalBasis,
  buildCr107LegalBasis,
  buildCr108LegalBasis,
  buildCr109LegalBasis,
  formatLegalBasisSummary,
} from "@audita-reforma/core";
import type { LegalBasis, RuleCode } from "@audita-reforma/core";
import { LegalText } from "./LegalText";

interface RuleDocItem {
  readonly code: RuleCode;
  readonly title: string;
  readonly checks: string;
  readonly triggersWhen: string;
  readonly basis: LegalBasis;
}

function getNfeRules(): readonly RuleDocItem[] {
  return [
    {
      code: "CR001",
      title: "Presença dos grupos de IBS e CBS",
      checks:
        "Verifica se cada item da NF-e traz o grupo <IBSCBS> e exatamente os grupos que o CST e o cClassTrib exigem na tabela oficial: tributação normal, monofásica ou regular, transferência e estorno de crédito, ajuste de competência e crédito presumido da Zona Franca de Manaus. Confere também o grupo de compra governamental. Leva em conta a finalidade da nota (finNFe), o regime que a nota declara (CRT e tpRegimeIBSCBS) e a data de emissão. O cadastro do Simples Nacional não é consultado.",
      triggersWhen:
        "Falta <IBSCBS> ou outro grupo exigido, ou aparece um grupo que o CST ou o cClassTrib não admite. Gera aviso, e não erro, informar <IBSCBS> em nota de ajuste emitida a partir de 04/12/2026, porque só a NT 2025.002 (regra UB12-05) o proíbe e a rejeição ainda não está ativa, e em nota de MEI. Nos dois casos, o conteúdo dele e os totais não são conferidos, salvo em devolução e retorno por recusa de MEI. No Simples Nacional sem regime regular, a falta do grupo gTribSN é erro em notas emitidas a partir de 01/03/2027, quando o CST exige tributação. As outras combinações de regime e grupos do Simples, o código de atividade (cAtivSN) e o cClassTrib incompatível com o Simples geram aviso. A falta do grupo da tributação monofásica e a falta de <IBSCBS> na importação só são erro em notas emitidas a partir de 01/03/2027; antes disso, saem como não conferido. Com emitente de CPF, a falta de <IBSCBS> também sai como não conferido: a obrigação da pessoa física só começa em 01/01/2027 e, desde então, o emitente pode ser nanoempreendedor, que é dispensado. O mesmo vale sempre que não dá para afirmar que o grupo é exigido ou proibido.",
      basis: buildCr001LegalBasis(undefined, { citesIndividualStart: true }),
    },
    {
      code: "CR002",
      title: "Validade e vigência do CST",
      checks:
        "Confere se o CST informado existe na tabela oficial do Portal NF-e e se estava vigente na data de emissão da nota (dhEmi).",
      triggersWhen:
        "O CST está ausente ou não consta na tabela oficial carregada. CST fora do período de vigência na data de emissão gera aviso, e não erro: a tabela traz as datas, mas não foi localizada regra de rejeição.",
      basis: buildCr002LegalBasis(),
    },
    {
      code: "CR003",
      title: "Compatibilidade, modelo e vigência do cClassTrib",
      checks:
        "Confere se o cClassTrib de 6 dígitos existe na tabela oficial, se pertence ao mesmo CST informado no item, se é permitido na NF-e (modelo 55) e se estava vigente em dhEmi.",
      triggersWhen:
        "O cClassTrib está ausente, não existe na tabela oficial, pertence a outro CST ou não é permitido na NF-e. Código fora de vigência na data de emissão gera aviso, e não erro, como na CR002.",
      basis: buildCr003LegalBasis(),
    },
    {
      code: "CR004",
      title: "Redução, diferimento e valor da CBS",
      checks:
        "Compara a redução de alíquota (pRedAliq) com a prevista na tabela oficial para o cClassTrib, confere se o CST admite ou exige redução e diferimento, recalcula o valor diferido (vDif) e a alíquota efetiva (com o redutor de compra governamental) e, com os valores corretos, recalcula o vCBS. O percentual de diferimento (pDif) não consta das tabelas oficiais: o cálculo usa o da nota, e o percentual sai como não conferido. A redução da base (gRedBC) também não é conferida, porque depende da nota de aquisição do bem: o cálculo usa a da nota, e a redução sai como não conferida.",
      triggersWhen:
        "O grupo gRed ou gDif falta quando é exigido ou aparece quando não é admitido; pRedAliq difere da tabela; pAliqEfet difere da recalculada; vDif ou vCBS diferem do recalculado em mais de R$ 0,01; ou há devolução de tributo (gDevTrib) em nota emitida a partir de 09/12/2026. Antes dessa data, gDevTrib sai como não conferido.",
      basis: buildCr004LegalBasis(),
    },
    {
      code: "CR005",
      title: "Redução, diferimento e valor do IBS",
      checks:
        "Faz as mesmas conferências da CR004 em separado para o IBS da UF e do Município e recalcula vIBSUF e vIBSMun (considerando compra governamental). Confere também se vIBS é a soma exata de vIBSUF e vIBSMun declarados no item, menos o crédito presumido quando a tabela oficial manda deduzi-lo (indDeduzCredPres = 1).",
      triggersWhen:
        "Ocorre, no IBS da UF ou do Município, alguma das situações de redução ou diferimento descritas na CR004; vIBSUF ou vIBSMun diferem do recalculado em mais de R$ 0,01; vIBS difere da soma das parcelas declaradas em qualquer valor (rejeição 1150); ou há devolução de tributo (gDevTrib) em nota emitida a partir de 03/08/2026. Antes dessa data, gDevTrib sai como não conferido.",
      basis: buildCr005LegalBasis(),
    },
    {
      code: "CR006",
      title: "Totalização em total/IBSCBSTot",
      checks:
        "Soma os itens da nota e compara com os totalizadores de IBSCBSTot (vBCIBSCBS quando informado, vDif, vDevTrib, vIBSUF, vIBSMun, vIBS, vCBS, vCredPres, vCredPresCondSus e o estorno de crédito). Total não informado conta como zero. Em notas emitidas a partir de 14/12/2026, compara também o total do Simples Nacional (gTribSN).",
      triggersWhen:
        "O grupo IBSCBSTot está ausente e algum item tem o grupo IBSCBS, mesmo sem tributação, ou algum totalizador difere da soma exata dos itens. No Simples Nacional, também quando o total gTribSN falta ou aparece sem o grupo nos itens (rejeições 1275 e 1276). A diferença em vBCIBSCBS e em vCredPresCondSus gera aviso, e não erro, porque a NT 2025.002 não tem regra de validação que os compare com os itens.",
      basis: buildCr006LegalBasis(),
    },
    {
      code: "CR007",
      title: "Alíquota nominal de IBS e CBS",
      checks:
        "Compara pIBSUF, pIBSMun e pCBS com as alíquotas da lei e, na CBS, com a tabela oficial do Informe Técnico 2026.002. Em 2026: 0,1% para a UF, 0% para o Município e 0,9% de CBS. De 01/03 a 31/12/2027: 0,05% para a UF, 0,05% para o Município e 10,4% de CBS. Em 2028, só o IBS. Em compra governamental de 2027 e 2028, o IBS vai todo para o ente comprador e, na compra da União, é somado à CBS. Nos códigos de tributação regular, a alíquota do item deve ser zero.",
      triggersWhen:
        "Uma dessas alíquotas é diferente em nota de 2026, ou a CBS é diferente em nota de 01/03 a 31/12/2027. A alíquota de 2027 em nota de 2026 gera aviso, e não erro, porque a NT 2025.002 v1.62 manda aceitar as dos dois anos até 28/02/2027. Também geram aviso: IBS a partir de 2027, compra governamental a partir de 2027, nota de 2025, CBS de 2027 em nota de homologação e código que a tabela oficial traz como “Sem alíquota”. Saem como não conferido: a alíquota diferente em nota de homologação de 2026, a finalidade ou o regime que a NT 2025.002 dispensa dessa conferência e a alíquota sem valor oficial para comparar, como a CBS a partir de 2028. Em compra governamental, gera aviso o redutor (pRedutor) diferente de 39,7% de 01/03 a 31/12/2027; de 2028 em diante, ele sai como não conferido, porque ainda não tem percentual oficial. No Simples Nacional com excesso de sublimite e sem regime regular, gera aviso, a partir de 01/03/2027, a CBS diferente de zero em gIBSCBS.",
      basis: buildCr007LegalBasis(),
    },
  ];
}

function getNfseRules(): readonly RuleDocItem[] {
  return [
    {
      code: "CR101",
      title: "Falta do destaque de IBS e CBS",
      checks:
        "Verifica se a NFS-e com competência a partir de 01/10/2026 traz o grupo IBSCBS, com CST, cClassTrib, base, alíquotas e valores, nos serviços da lista da LC 116/2003.",
      triggersWhen:
        "Falta o grupo inteiro ou, em CST com tributação, faltam a base, as alíquotas ou os valores. Sai como não conferido, e não erro, quando não dá para afirmar que o destaque já é exigido: competência anterior a 01/10/2026; nota de homologação; código de serviço inválido; subitens 1.03, 1.05, 1.09 e 16.01 e operações fora da lista, que têm data própria; serviços que podem ser registrados na DeRE; possível plataforma digital; e emitente sem CNPJ. As fontes oficiais se contradizem sobre a rejeição da falta do grupo em 2026.",
      basis: buildCr101LegalBasis(),
    },
    {
      code: "CR102",
      title: "Validade e vigência do CST",
      checks:
        "Confere se o CST existe na tabela oficial e se está vigente na data de competência (dCompet).",
      triggersWhen:
        "O CST está ausente ou não consta na tabela oficial. Fora de vigência, gera aviso, e não erro, porque não foi localizada regra de rejeição.",
      basis: buildCr102LegalBasis(),
    },
    {
      code: "CR103",
      title: "Compatibilidade, uso na NFS-e e vigência do cClassTrib",
      checks:
        "Confere se o cClassTrib existe na tabela oficial, pertence ao CST da nota, é permitido na NFS-e e está vigente na data de competência.",
      triggersWhen:
        "O cClassTrib está ausente, não existe, é de outro CST ou não é permitido na NFS-e. Fora de vigência, gera aviso, e não erro, como na CR102.",
      basis: buildCr103LegalBasis(),
    },
    {
      code: "CR104",
      title: "Redução, alíquota efetiva e valor da CBS",
      checks:
        "Compara a redução de alíquota com a da tabela oficial para o cClassTrib, confere a alíquota efetiva e recalcula o vCBS sobre a base informada.",
      triggersWhen:
        "A redução falta, é indevida ou difere da tabela; a alíquota efetiva difere da recalculada; ou o vCBS difere em mais de R$ 0,01. Diferimento, tributação regular, crédito presumido e operação com a Zona Franca de Manaus saem como não conferido.",
      basis: buildCr104LegalBasis(),
    },
    {
      code: "CR105",
      title: "Redução, alíquota efetiva e valor do IBS",
      checks:
        "Faz as mesmas conferências da CR104, em separado, para o IBS do estado e do município.",
      triggersWhen:
        "Ocorre, no IBS estadual ou no municipal, alguma das situações da CR104: redução ou alíquota efetiva errada, ou valor com diferença maior que R$ 0,01.",
      basis: buildCr105LegalBasis(),
    },
    {
      code: "CR106",
      title: "Total do IBS e total da nota",
      checks:
        "Confere se vIBSTot é a soma do IBS estadual com o municipal e se vTotNF é igual ao valor líquido (vLiq). Em 2026, o IBS e a CBS ainda não são somados ao total.",
      triggersWhen:
        "vIBSTot difere da soma em mais de R$ 0,01. A diferença entre vTotNF e o valor líquido, em qualquer valor, gera aviso, e não erro, porque só o Anexo I da NFS-e prevê essa igualdade.",
      basis: buildCr106LegalBasis(),
    },
    {
      code: "CR107",
      title: "Alíquotas de 2026",
      checks:
        "Compara as alíquotas da nota com as da lei: 0,1% de IBS estadual, 0% de IBS municipal e 0,9% de CBS.",
      triggersWhen:
        'Uma dessas alíquotas é diferente. Gera aviso, e não erro, com cClassTrib de regime específico, como serviços financeiros e planos de saúde: a lei aplica as mesmas alíquotas (LC 214/2025, art. 348, III, "b"), mas a tabela oficial não traz a do código. Sai como não conferido em nota de homologação.',
      basis: buildCr107LegalBasis(),
    },
    {
      code: "CR108",
      title: "Base de cálculo",
      checks:
        "Recalcula a base de 2026: valor do serviço, menos desconto incondicional, ISS, PIS e COFINS.",
      triggersWhen:
        "A base informada difere da recalculada em qualquer valor. Sai como não conferido, e não erro, quando há dedução, repasse, reembolso ou outro ajuste, quando falta o ISS, ou quando o PIS e a COFINS estão ausentes, retidos ou ambíguos. Gera aviso quando os descontos e os tributos passam do valor do serviço. A diferença de base não entra no impacto em reais.",
      basis: buildCr108LegalBasis(),
    },
    {
      code: "CR109",
      title: "NBS e cClassTrib de saúde e de educação desportiva",
      checks:
        "Em dois cClassTrib, confere se a NBS da nota é uma das que a lei prevê: as do Anexo III da LC 214/2025 no 200029 (saúde) e a 1.2205.12.00 no 200041 (educação desportiva).",
      triggersWhen:
        "Gera só aviso, nunca erro: os dois códigos não combinam, mas a nota não mostra qual deles está errado. Não sugere código e não entra no impacto em reais. Creche (1.2201.11.00) e serviço a pessoas em vulnerabilidade social (1.2303.00.00) com o 200029 saem como não conferido, porque as fontes oficiais divergem. Sem a NBS, a regra não se manifesta.",
      basis: buildCr109LegalBasis(),
    },
  ];
}

function RuleCard({ rule }: { readonly rule: RuleDocItem }) {
  return (
    <article className="rule-card">
      <div className="rule-card__head">
        <span className="rule-code">{rule.code}</span>
        <h4 className="rule-card__title">{rule.title}</h4>
      </div>
      <dl className="rule-card__meta">
        <div>
          <dt>O que confere</dt>
          <dd>{rule.checks}</dd>
        </div>
      </dl>
      <details className="rule-card__details">
        <summary className="rule-card__toggle">
          Critérios e fundamentação legal<span className="sr-only"> da {rule.code}</span>
        </summary>
        <dl className="rule-card__meta">
          <div>
            <dt>Quando aponta</dt>
            <dd>{rule.triggersWhen}</dd>
          </div>
          <div>
            <dt>Fundamentação legal</dt>
            <dd className="rule-card__basis">
              <LegalText text={formatLegalBasisSummary(rule.basis)} />
            </dd>
          </div>
        </dl>
      </details>
    </article>
  );
}

export function RulesSection() {
  const groups = [
    { title: "NF-e, modelo 55 (CR001 a CR007)", rules: getNfeRules() },
    { title: "NFS-e nacional (CR101 a CR109)", rules: getNfseRules() },
  ];

  return (
    <section id="regras" className="content-section" aria-labelledby="regras-heading">
      <div className="content-section__header">
        <p className="content-section__eyebrow">CONFERÊNCIA FISCAL</p>
        <h2 id="regras-heading" className="content-section__title">
          Regras de conferência
        </h2>
        <p className="content-section__lead">
          Todas as regras executam cálculos em centavos inteiros e <code>BigInt</code> (sem ponto
          flutuante) usando exclusivamente os códigos das tabelas oficiais do Portal NF-e.
        </p>
        <p className="content-section__lead">
          <strong>Erro</strong> é o que a lei ou uma regra em vigor sustenta.{" "}
          <strong>Aviso</strong> é algo na nota que contraria uma orientação ou não combina, sem
          base suficiente para erro. <strong>Não conferido</strong> é falta de dado ou de fonte: não
          diz nada contra a nota.
        </p>
        <p className="content-section__lead">
          Na NF-e, as divergências das regras CR001 a CR006 só são erro em nota emitida a partir de
          01/01/2026, quando os campos passam a ter valor jurídico para os novos tributos (NT
          2025.002), ou da data própria da regra, se for posterior. Em nota anterior ou sem data
          válida, são aviso e não entram no impacto em reais.
        </p>
      </div>

      {groups.map(({ title, rules }) => (
        <div key={title} className="rules-group">
          <h3 className="rules-group__title">{title}</h3>
          <div className="rules-grid">
            {rules.map((rule) => (
              <RuleCard key={rule.code} rule={rule} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
