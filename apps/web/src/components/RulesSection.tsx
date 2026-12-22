import {
  buildCr001LegalBasis,
  buildCr002LegalBasis,
  buildCr003LegalBasis,
  buildCr004LegalBasis,
  buildCr005LegalBasis,
  buildCr006LegalBasis,
  formatLegalBasisSummary,
} from "@audita-reforma/core";
import type { LegalBasis, RuleCode } from "@audita-reforma/core";

interface RuleDocItem {
  readonly code: RuleCode;
  readonly title: string;
  readonly checks: string;
  readonly triggersWhen: string;
  readonly basis: LegalBasis;
}

function getRulesCatalog(): readonly RuleDocItem[] {
  return [
    {
      code: "CR001",
      title: "Presença do grupo IBSCBS",
      checks:
        "Verifica se cada item da NF-e traz o grupo <IBSCBS> e, quando o CST exige tributação normal, se o subgrupo <gIBSCBS> foi preenchido. Leva em conta a finalidade da nota (finNFe), o regime do emitente (CRT) e a data de emissão.",
      triggersWhen:
        "O grupo era exigido na data de emissão e o item não possui <IBSCBS>, ou traz um CST que exige tributação sem informar <gIBSCBS> (nem outro grupo específico aplicável). Quando não dá para afirmar que o grupo é exigido, a nota recebe um aviso NOT_CHECKED em vez de erro.",
      basis: buildCr001LegalBasis(),
    },
    {
      code: "CR002",
      title: "Validade e vigência do CST",
      checks:
        "Confere se o CST informado existe na tabela oficial do Portal NF-e e se estava vigente na data de emissão da nota (dhEmi).",
      triggersWhen:
        "O CST está ausente, não consta na tabela oficial carregada ou está fora do período de vigência na data de emissão.",
      basis: buildCr002LegalBasis(),
    },
    {
      code: "CR003",
      title: "Compatibilidade e vigência do cClassTrib",
      checks:
        "Confere se o cClassTrib de 6 dígitos existe na tabela oficial, se pertence ao mesmo CST informado no item e se estava vigente em dhEmi.",
      triggersWhen:
        "O cClassTrib está ausente, não existe na tabela oficial, aponta para outro CST ou estava fora de vigência na data de emissão.",
      basis: buildCr003LegalBasis(),
    },
    {
      code: "CR004",
      title: "Redução, diferimento e valor da CBS",
      checks:
        "Compara a redução de alíquota (pRedAliq) com a prevista na tabela oficial para o cClassTrib, confere se o CST admite ou exige redução e diferimento, recalcula o valor diferido (vDif) e a alíquota efetiva (com o redutor de compra governamental) e, com os valores corretos, recalcula o vCBS. O percentual de diferimento (pDif) é aceito como declarado, porque não consta das tabelas oficiais.",
      triggersWhen:
        "O grupo gRed ou gDif falta quando é exigido ou aparece quando não é admitido; pRedAliq difere da tabela; pAliqEfet difere da recalculada; vDif ou vCBS diferem do recalculado em mais de R$ 0,01; ou há devolução de tributo (gDevTrib) em nota emitida a partir de 09/12/2026. Antes dessa data, gDevTrib gera aviso, não erro.",
      basis: buildCr004LegalBasis(),
    },
    {
      code: "CR005",
      title: "Redução, diferimento e valor do IBS",
      checks:
        "Faz as mesmas conferências da CR004 em separado para o IBS da UF e do Município e recalcula vIBSUF, vIBSMun e o total vIBS do item (considerando compra governamental e dedução de crédito presumido quando indDeduzCredPres = 1).",
      triggersWhen:
        "Ocorre, no IBS da UF ou do Município, alguma das situações de redução ou diferimento descritas na CR004; vIBSUF, vIBSMun ou vIBS diferem do recalculado em mais de R$ 0,01; ou há devolução de tributo (gDevTrib) em nota emitida a partir de 03/08/2026. Antes dessa data, gDevTrib gera aviso, não erro.",
      basis: buildCr005LegalBasis(),
    },
    {
      code: "CR006",
      title: "Totalização em total/IBSCBSTot",
      checks:
        "Soma os itens da nota e compara com cada totalizador presente em IBSCBSTot (vBCIBSCBS quando informado, vDif, vDevTrib, vIBSUF, vIBSMun, vIBS, vCBS, vCredPres e vCredPresCondSus).",
      triggersWhen:
        "O grupo IBSCBSTot está ausente havendo itens tributados/com crédito presumido, ou qualquer totalizador presente difere da soma exata dos itens.",
      basis: buildCr006LegalBasis(),
    },
  ];
}

export function RulesSection() {
  const rules = getRulesCatalog();

  return (
    <section id="regras" className="content-section" aria-labelledby="regras-heading">
      <div className="content-section__header">
        <p className="content-section__eyebrow">CONFERÊNCIA FISCAL</p>
        <h2 id="regras-heading" className="content-section__title">
          Regras de conferência (CR001 a CR006)
        </h2>
        <p className="content-section__lead">
          Todas as regras executam cálculos em centavos inteiros e <code>BigInt</code> (sem ponto
          flutuante) usando exclusivamente os códigos das tabelas oficiais do Portal NF-e.
        </p>
      </div>

      <div className="rules-grid">
        {rules.map((rule) => (
          <article key={rule.code} className="rule-card">
            <div className="rule-card__head">
              <span className="rule-code">{rule.code}</span>
              <h3 className="rule-card__title">{rule.title}</h3>
            </div>
            <dl className="rule-card__meta">
              <div>
                <dt>O que confere</dt>
                <dd>{rule.checks}</dd>
              </div>
              <div>
                <dt>Quando aponta divergência</dt>
                <dd>{rule.triggersWhen}</dd>
              </div>
              <div>
                <dt>Fundamentação legal</dt>
                <dd className="rule-card__basis">{formatLegalBasisSummary(rule.basis)}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}
