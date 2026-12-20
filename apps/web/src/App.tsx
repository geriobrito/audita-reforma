import { getAppSummary } from "./summary";

export function App() {
  return (
    <main>
      <h1>Audita Reforma</h1>
      <p>{getAppSummary()}</p>
      <p>Estrutura inicial pronta. Nenhuma regra de conferência ativa ainda.</p>
    </main>
  );
}
