import { useState } from "react";
import type { CalculatorRegime } from "@audita-reforma/core";
import { REGIME_LABELS, SIMULATION_NOTICE, evaluateForm } from "../calculator-form";
import type { CalculatorForm } from "../calculator-form";
import { ClassTribPicker } from "./ClassTribPicker";
import { SimulationResult } from "./SimulationResult";
import { REPOSITORY_URL } from "./SiteHeader";

const SOURCES_URL = `${REPOSITORY_URL}/blob/main/docs/fontes-calculadora.md`;

interface MoneyFieldProps {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly value: string;
  readonly error: string | undefined;
  readonly onChange: (value: string) => void;
}

function MoneyField({ id, label, hint, value, error, onChange }: MoneyFieldProps) {
  // O erro só aparece depois de sair do campo, para não piscar durante a digitação.
  const [isTouched, setIsTouched] = useState(false);
  const shownError = isTouched ? error : undefined;
  return (
    <div className="calc-field">
      <label className="calc-field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="calc-field__control"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        maxLength={24}
        placeholder="0,00"
        aria-invalid={shownError !== undefined}
        aria-describedby={`${id}-ajuda ${id}-erro`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => setIsTouched(true)}
      />
      <p id={`${id}-erro`} className="calc-field__error" role="alert">
        {shownError}
      </p>
      <p id={`${id}-ajuda`} className="calc-field__hint">
        {hint}
      </p>
    </div>
  );
}

interface CalculatorPageProps {
  readonly form: CalculatorForm;
  readonly onChange: (form: CalculatorForm) => void;
}

export function CalculatorPage({ form, onChange }: CalculatorPageProps) {
  const evaluation = evaluateForm(form);
  const update = (change: Partial<CalculatorForm>) => onChange({ ...form, ...change });

  return (
    <>
      <section className="hero hero--page" aria-labelledby="calculadora-heading">
        <div className="container hero__inner">
          <h1 id="calculadora-heading" className="hero__title">
            Calculadora IBS/CBS
          </h1>
          <p className="hero__subtitle">
            Simule uma operação sem precisar do XML. O cálculo é feito no seu navegador, e nada do que
            você digita é gravado ou enviado.
          </p>
        </div>
      </section>

      <main
        id="calculadora"
        className="container main-content calc"
        aria-labelledby="calculadora-heading"
        tabIndex={-1}
      >
        <div className="calc-grid">
          <section className="card" aria-labelledby="calc-operacao">
            <h2 id="calc-operacao" className="section-title calc-form__title">
              Operação
            </h2>
            <div className="calc-field">
              <label className="calc-field__label" htmlFor="calc-data">
                Data da operação
              </label>
              <input
                id="calc-data"
                className="calc-field__control"
                type="date"
                autoComplete="off"
                aria-describedby="calc-data-ajuda"
                value={form.date}
                onChange={(event) => update({ date: event.target.value })}
              />
              <p id="calc-data-ajuda" className="calc-field__hint">
                A data define as alíquotas.
              </p>
            </div>

            <div className="calc-field">
              <label className="calc-field__label" htmlFor="calc-regime">
                Regime de quem vende
              </label>
              <select
                id="calc-regime"
                className="calc-field__control"
                autoComplete="off"
                value={form.regime}
                onChange={(event) => update({ regime: event.target.value as CalculatorRegime })}
              >
                {Object.entries(REGIME_LABELS).map(([regime, label]) => (
                  <option key={regime} value={regime}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <ClassTribPicker
              code={form.classTribCode}
              onChange={(classTribCode) => update({ classTribCode })}
            />

            <MoneyField
              id="calc-valor"
              label="Valor da operação (R$)"
              hint="O valor cobrado, com frete, juros e demais acréscimos."
              value={form.operation}
              error={evaluation.errors.operation}
              onChange={(operation) => update({ operation })}
            />
            <MoneyField
              id="calc-exclusoes"
              label="Valores fora da base (R$, opcional)"
              hint="Some ICMS, ISS, PIS, Cofins, IPI e desconto incondicional que estejam dentro do valor da operação."
              value={form.excluded}
              error={evaluation.errors.excluded}
              onChange={(excluded) => update({ excluded })}
            />
          </section>

          <div className="calc-side">
            <p className="calc-disclaimer" role="note">
              {SIMULATION_NOTICE}
            </p>
            <SimulationResult form={form} evaluation={evaluation} />
          </div>
        </div>

        <section className="card" aria-labelledby="calc-limites">
          <h2 id="calc-limites" className="card-subheading">
            O que a simulação não faz
          </h2>
          <ul className="calc-limits">
            <li>Não verifica se o cClassTrib escolhido serve ao produto ou serviço.</li>
            <li>
              Não calcula combustíveis, alíquota fixa de imóveis, diferimento, suspensão, Zona Franca,
              compra governamental, crédito presumido nem Imposto Seletivo.
            </li>
            <li>Não mostra créditos nem o valor a recolher.</li>
            <li>
              Pode dar R$ 0,01 de diferença em relação à conferência de XML quando a conta termina
              exatamente em meio centavo: aqui o arredondamento é o da calculadora da Receita Federal.
            </li>
          </ul>
          <p className="calc-limits__more">
            <a href={SOURCES_URL} target="_blank" rel="noopener noreferrer">
              Fontes e decisões do cálculo
              <span className="sr-only"> (abre em nova aba)</span>
            </a>
          </p>
        </section>
      </main>
    </>
  );
}
