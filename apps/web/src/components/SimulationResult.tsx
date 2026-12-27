import { formatCentsBrl } from "@audita-reforma/core";
import type { CalculatedTax } from "@audita-reforma/core";
import { buildCopyText, describePending, formatPercent } from "../calculator-form";
import type { CalculatorForm, FormEvaluation } from "../calculator-form";
import { CopyResult } from "./CopyResult";
import { LegalText } from "./LegalText";

type Result = NonNullable<FormEvaluation["result"]>;
type Calculated = Extract<Result, { status: "calculated" }>;

function TaxValue({ name, tax }: { readonly name: string; readonly tax: CalculatedTax }) {
  return (
    <li className="calc-tax">
      <h3 className="calc-tax__name">{name}</h3>
      <p className="calc-tax__value">{formatCentsBrl(tax.valueCents)}</p>
      <dl className="calc-tax__rates">
        <div>
          <dt>Alíquota</dt>
          <dd>{formatPercent(tax.nominalRateScale4)}</dd>
        </div>
        <div>
          <dt>Redução</dt>
          <dd>{formatPercent(tax.reductionScale4)}</dd>
        </div>
        <div>
          <dt>Alíquota efetiva</dt>
          <dd>{formatPercent(tax.effectiveRateScale4)}</dd>
        </div>
      </dl>
    </li>
  );
}

function NoticeList({ notices }: { readonly notices: readonly string[] }) {
  return (
    notices.length > 0 && (
      <ul className="calc-notices" aria-label="Avisos do resultado">
        {notices.map((notice) => (
          <li key={notice}>
            <LegalText text={notice} />
          </li>
        ))}
      </ul>
    )
  );
}

function CalculatedValues({
  result,
  input,
}: {
  readonly result: Calculated;
  readonly input: FormEvaluation["input"];
}) {
  const { baseCents, cbs, ibsUf, ibsMun, ibsCents, notices, isEstimate } = result;
  return (
    <>
      {/* A estimativa se explica antes do valor. */}
      {isEstimate && <NoticeList notices={notices} />}
      <p className="calc-base">
        Base de cálculo: <strong>{formatCentsBrl(baseCents)}</strong>
        {input.excludedCents > 0 && (
          <span className="calc-base__detail">
            {formatCentsBrl(input.operationCents)} menos {formatCentsBrl(input.excludedCents)} fora da
            base
          </span>
        )}
      </p>
      <ul className="calc-taxes">
        <TaxValue name="CBS" tax={cbs} />
        <TaxValue name="IBS estadual" tax={ibsUf} />
        <TaxValue name="IBS municipal" tax={ibsMun} />
      </ul>
      <p className="calc-total">
        IBS total (estadual + municipal): <strong>{formatCentsBrl(ibsCents)}</strong>
      </p>
      {!isEstimate && <NoticeList notices={notices} />}
    </>
  );
}

const TITLES: Readonly<Record<Result["status"], string>> = {
  calculated: "Resultado",
  untaxed: "Sem IBS e CBS a calcular",
  notCalculated: "Não calculado",
};

function summarize(result: Result): string {
  return result.status === "calculated"
    ? `CBS: ${formatCentsBrl(result.cbs.valueCents)}. IBS: ${formatCentsBrl(result.ibsCents)}.${result.isEstimate ? " Estimativa." : ""}`
    : `${TITLES[result.status]}. ${result.reason}`;
}

interface SimulationResultProps {
  readonly form: CalculatorForm;
  readonly evaluation: FormEvaluation;
}

export function SimulationResult({ form, evaluation }: SimulationResultProps) {
  const { result, input } = evaluation;
  const copyText = result && buildCopyText(form, { ...evaluation, result });
  return (
    <section className="card calc-result" aria-labelledby="calc-resultado">
      <header className="calc-result__head">
        <h2 id="calc-resultado" className="section-title">
          {result ? TITLES[result.status] : "Resultado"}
        </h2>
        {result?.status === "calculated" && result.isEstimate && (
          <span className="calc-result__badge">Estimativa</span>
        )}
      </header>

      <p className="sr-only" role="status">
        {result ? summarize(result) : ""}
      </p>

      {!result && <p className="calc-result__text">{describePending(form, evaluation)}</p>}
      {result?.status === "calculated" && <CalculatedValues result={result} input={input} />}
      {result && result.status !== "calculated" && (
        <p className="calc-result__text">
          <LegalText text={result.reason} />
        </p>
      )}

      {result && copyText && (
        <>
          <div className="calc-sources">
            <h3 className="calc-sources__title">Fontes</h3>
            <ul>
              {result.sources.map((source) => (
                <li key={source}>
                  <LegalText text={source} />
                </li>
              ))}
            </ul>
          </div>
          {/* A chave desfaz o "copiado" quando o resultado muda. */}
          <CopyResult key={copyText} text={copyText} />
        </>
      )}

      <p className="calc-next">
        Já emitiu a nota? <a href="#conferir">Confira o XML</a>.
      </p>
    </section>
  );
}
