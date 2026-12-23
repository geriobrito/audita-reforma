import {
  buildCr001LegalBasis,
  buildCr002LegalBasis,
  buildCr003LegalBasis,
  buildCr004LegalBasis,
  buildCr005LegalBasis,
  buildCr006LegalBasis,
  buildCr007LegalBasis,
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

function getRulesCatalog(): readonly RuleDocItem[] {
  return [
    {
      code: "CR001",
      title: "Presença dos grupos de IBS e CBS",
      checks:
        "Verifica se cada item da NF-e traz o grupo <IBSCBS> e exatamente os grupos que o CST e o cClassTrib exigem na tabela oficial: tributação normal, monofásica ou regular, transferência e estorno de crédito, ajuste de competência e crédito presumido da Zona Franca de Manaus. Confere também o grupo de compra governamental. Leva em conta a finalidade da nota (finNFe), o regime do emitente (CRT) e a data de emissão.",
      triggersWhen:
        "Falta <IBSCBS> ou outro grupo exigido, ou aparece um grupo que o CST ou o cClassTrib não admite. Também é erro informar <IBSCBS> em nota de ajuste emitida a partir de 04/12/2026 (NT 2025.002, regra UB12-05) ou em nota de MEI emitida a partir de 30/10/2026 (NT 2026.005), exceto devolução e retorno por recusa. Quando o grupo é indevido, o conteúdo dele e os totais não são conferidos. A falta do grupo da tributação monofásica e a falta de <IBSCBS> na importação só são erro em notas emitidas a partir de 01/03/2027; antes disso, geram aviso. Quando não dá para afirmar que o grupo é exigido ou proibido, a nota recebe um aviso NOT_CHECKED em vez de erro.",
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
      title: "Compatibilidade, modelo e vigência do cClassTrib",
      checks:
        "Confere se o cClassTrib de 6 dígitos existe na tabela oficial, se pertence ao mesmo CST informado no item, se é permitido na NF-e (modelo 55) e se estava vigente em dhEmi.",
      triggersWhen:
        "O cClassTrib está ausente, não existe na tabela oficial, pertence a outro CST, não é permitido na NF-e ou estava fora de vigência na data de emissão.",
      basis: buildCr003LegalBasis(),
    },
    {
      code: "CR004",
      title: "Redução, diferimento e valor da CBS",
      checks:
        "Compara a redução de alíquota (pRedAliq) com a prevista na tabela oficial para o cClassTrib, confere se o CST admite ou exige redução e diferimento, recalcula o valor diferido (vDif) e a alíquota efetiva (com o redutor de compra governamental) e, com os valores corretos, recalcula o vCBS. O percentual de diferimento (pDif) não consta das tabelas oficiais: o cálculo usa o da nota, e o item recebe um aviso. A redução da base (gRedBC) também não é conferida, porque depende da nota de aquisição do bem: o cálculo usa a da nota, e o item recebe um aviso.",
      triggersWhen:
        "O grupo gRed ou gDif falta quando é exigido ou aparece quando não é admitido; pRedAliq difere da tabela; pAliqEfet difere da recalculada; vDif ou vCBS diferem do recalculado em mais de R$ 0,01; ou há devolução de tributo (gDevTrib) em nota emitida a partir de 09/12/2026. Antes dessa data, gDevTrib gera aviso, não erro.",
      basis: buildCr004LegalBasis(),
    },
    {
      code: "CR005",
      title: "Redução, diferimento e valor do IBS",
      checks:
        "Faz as mesmas conferências da CR004 em separado para o IBS da UF e do Município e recalcula vIBSUF e vIBSMun (considerando compra governamental). Confere também se vIBS é a soma exata de vIBSUF e vIBSMun declarados no item, menos o crédito presumido quando a tabela oficial manda deduzi-lo (indDeduzCredPres = 1).",
      triggersWhen:
        "Ocorre, no IBS da UF ou do Município, alguma das situações de redução ou diferimento descritas na CR004; vIBSUF ou vIBSMun diferem do recalculado em mais de R$ 0,01; vIBS difere da soma das parcelas declaradas em qualquer valor (rejeição 1150); ou há devolução de tributo (gDevTrib) em nota emitida a partir de 03/08/2026. Antes dessa data, gDevTrib gera aviso, não erro.",
      basis: buildCr005LegalBasis(),
    },
    {
      code: "CR006",
      title: "Totalização em total/IBSCBSTot",
      checks:
        "Soma os itens da nota e compara com os totalizadores de IBSCBSTot (vBCIBSCBS quando informado, vDif, vDevTrib, vIBSUF, vIBSMun, vIBS, vCBS, vCredPres, vCredPresCondSus e o estorno de crédito). Total não informado conta como zero.",
      triggersWhen:
        "O grupo IBSCBSTot está ausente e algum item tem o grupo IBSCBS, mesmo sem tributação, ou algum totalizador difere da soma exata dos itens.",
      basis: buildCr006LegalBasis(),
    },
    {
      code: "CR007",
      title: "Alíquota nominal de IBS e CBS",
      checks:
        "Compara pIBSUF, pIBSMun e pCBS com as alíquotas da lei e, na CBS, com a tabela oficial do Informe Técnico 2026.002. Em 2026: 0,1% para a UF, 0% para o Município e 0,9% de CBS. De 01/03 a 31/12/2027: 0,05% para a UF, 0,05% para o Município e 10,4% de CBS. Em 2028, só o IBS. Em compra governamental de 2027 e 2028, o IBS vai todo para o ente comprador e, na compra da União, é somado à CBS. Nos códigos de tributação regular, a alíquota do item deve ser zero.",
      triggersWhen:
        "Uma dessas alíquotas é diferente em nota de 2026. Gera aviso, e não erro, em nota de outro ano, de homologação, com código que a tabela oficial traz como “Sem alíquota” ou em finalidade e regime que a NT 2025.002 dispensa dessa conferência. A CBS de 2027 passa a erro quando a tabela oficial trouxer o número, que hoje consta como “aguarda legislação”. Sem alíquota oficial para comparar, como a CBS a partir de 2028, a nota recebe um único aviso. Em compra governamental, também gera aviso o redutor (pRedutor) diferente de 39,7% de 01/03 a 31/12/2027 e, de 2028 em diante, o redutor que ainda não tem percentual oficial.",
      basis: buildCr007LegalBasis(),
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
          Regras de conferência (CR001 a CR007)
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
            </dl>
            <details className="rule-card__details">
              <summary className="rule-card__toggle">
                Critérios e fundamentação legal<span className="sr-only"> da {rule.code}</span>
              </summary>
              <dl className="rule-card__meta">
                <div>
                  <dt>Quando aponta divergência</dt>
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
        ))}
      </div>
    </section>
  );
}
