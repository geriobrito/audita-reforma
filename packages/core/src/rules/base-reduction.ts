import { formatCentsBrl } from "../money.js";
import type { AuditNotice, ParsedNfeItem, TaxName } from "../types.js";
import { NOTICE_ACTIONS } from "./actions.js";
import { createNotice } from "./registry/create.js";

/**
 * Avisa que a redução da base (gRedBC) do item não foi conferida. O valor depende do valor líquido
 * e do ano de aquisição do bem (LC 214/2025, arts. 406 e 407), que estão na nota de aquisição.
 */
export function buildBaseReductionNotice(
  item: ParsedNfeItem,
  isRecalculated: Readonly<Record<TaxName, boolean>>,
): AuditNotice | null {
  const details = item.ibsCbs?.details;
  if (!details?.hasBaseReduction) {
    return null;
  }

  const reductions = (
    [
      { name: "IBS", of: "do IBS", cents: details.baseReductionIbsCents },
      { name: "CBS", of: "da CBS", cents: details.baseReductionCbsCents },
    ] as const
  ).filter(({ cents }) => cents > 0);
  // Sem valor em nenhum dos dois, o aviso é do grupo e atinge ambos.
  const [first] = reductions;
  const only = reductions.length === 1 ? first : undefined;
  const amounts = reductions.map(({ name, cents }) => `${name}: ${formatCentsBrl(cents)}`);
  const recalculated = reductions.filter(({ name }) => isRecalculated[name]);

  let calculation = "";
  if (reductions.length === 0) {
    calculation =
      isRecalculated.IBS && isRecalculated.CBS
        ? " O grupo não traz valor de redução, e o imposto foi recalculado com a base cheia."
        : " O grupo não traz valor de redução.";
  } else if (recalculated.length === 0) {
    calculation = ` Redução informada na nota: ${amounts.join("; ")}.`;
  } else {
    const subject =
      recalculated.length === reductions.length && only === undefined
        ? "O imposto"
        : `O valor ${recalculated[0]!.of}`;
    calculation = ` ${subject} foi recalculado com a redução informada na nota (${amounts.join("; ")}).`;
  }

  return createNotice("NFE.baseReduction", {
    itemNumber: item.itemNumber,
    group: "gRedBC",
    ...(only !== undefined ? { tax: only.name } : {}),
    message: `Item ${item.itemNumber}: redução da base de cálculo (gRedBC)${only !== undefined ? ` ${only.of}` : ""} não conferida. A NT 2025.002 só a admite na venda ou revenda de bens de capital usados, e o valor depende de dados da nota de aquisição (LC 214/2025, arts. 406 e 407).${calculation}`,
    action: NOTICE_ACTIONS.baseReduction(reductions.length > 0),
  });
}
