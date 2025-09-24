import eventBus from "../utils/eventBus";
import { buildChartPayloadForForm } from "../services/chart.service";
import { broadcast } from "../utils/broadcast";

eventBus.on("chartUpdate", async (evt) => {
  if (!evt.formId) return;

  const payloads = await buildChartPayloadForForm(evt.formId);

  broadcast({
    type: "chartUpdate",
    formId: evt.formId,
    payload: payloads,
  });
});
