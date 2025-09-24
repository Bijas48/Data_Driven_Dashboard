import { Prisma, ProgramStudi } from "../../generated/prisma";
import prisma from "../prisma/client";

export type ChartPayload = {
  chartId: number;
  formId: number;
  type: string;
  title: string;
  priority: number;
  highlighted: boolean;
  acceptedCount: number;
  denominator: number | null;
  progressPercent: number | null;
  meta?: Record<string, any>;
};

// ---------- helpers ----------
function safeMeta(meta: any): Record<string, any> {
  return meta && typeof meta === "object" && !Array.isArray(meta) ? meta : {};
}

function buildNumericPayload(
  accepted: number,
  denom: number | null,
  target?: number,
  satuan?: string
) {
  const percent =
    denom && denom > 0 ? Math.min(100, (accepted / denom) * 100) : null;
  return {
    acceptedCount: accepted,
    denominator: denom,
    progressPercent: percent,
    meta: {
      target: target ?? denom,
      satuan: satuan ?? "unit",
    } as Record<string, any>,
  };
}

function buildQualitativePayload(
  results: { prodi: string; current?: string }[],
  target?: string,
  satuan?: string
) {
  const total = results.length;
  const achievedCount = results.filter(
    (r) => r.current && r.current === target
  ).length;

  return {
    acceptedCount: achievedCount,
    denominator: total,
    progressPercent: total > 0 ? (achievedCount / total) * 100 : null,
    meta: {
      target,
      satuan: satuan ?? "status",
      achieved: achievedCount === total && total > 0,
      details: results.map((r) => ({
        prodi: r.prodi,
        current: r.current ?? null,
        achieved: r.current === target,
      })),
    },
  };
}

// ---------- chart payload builder ----------
export async function buildChartPayloadForChartConfig(
  chartConfigId: number
): Promise<ChartPayload | null> {
  const chart = await prisma.chartConfig.findUnique({
    where: { id: chartConfigId },
    include: {
      form: {
        select: {
          id: true,
          title: true,
          denominator: true,
          targets: true,
          aggregation: true,
          isCumulative: true,
        },
      },
    },
  });

  if (!chart || !chart.form) return null;

  const target = chart.form.targets[0] ?? null;

  let baseMetrics;

  if (chart.form.aggregation === "SUM") {
    const total = await aggregateMetric(
      chart.form.id,
      "SUM",
      chart.form.isCumulative
    );
    baseMetrics = buildNumericPayload(
      total,
      chart.form.denominator,
      target?.valueNumber ?? undefined,
      target?.satuan ?? undefined
    );
  } else if (chart.form.aggregation === "TARGET_MATCH") {
    const targetMatch = await aggregateMetric(
      chart.form.id,
      "TARGET_MATCH",
      chart.form.isCumulative
    );
    baseMetrics = buildNumericPayload(
      targetMatch,
      chart.form.denominator,
      target?.valueNumber ?? undefined,
      target?.satuan ?? undefined
    );
  } else if (chart.form.aggregation === "COUNT") {
    baseMetrics = await handleCountAggregation(
      chart.form.id,
      chart.form.isCumulative,
      target ?? undefined,
      chart.form.denominator
    );
  } else if (chart.form.aggregation === "RATIO") {
    const { numerator, ratio } = await aggregateRatio(
      chart.form.id,
      chart.form.isCumulative
    );

    baseMetrics = {
      acceptedCount: numerator, // jumlah respon accepted
      denominator: chart.form.denominator,
      progressPercent:
        chart.form.denominator && chart.form.denominator > 0
          ? Math.min(100, ratio * 100)
          : null,
      meta: {
        target: target?.valueNumber ?? chart.form.denominator,
        satuan: target?.satuan ?? "ratio",
      },
    };
  } else {
    baseMetrics = buildNumericPayload(0, chart.form.denominator);
  }

  const metricField = await prisma.field.findFirst({
    where: { formId: chart.form.id, isMetric: true },
  });

  if (metricField) {
    const grouped = await aggregateGroupedValues(
      chart.form.id,
      metricField.id,
      "prodi",
      chart.form.aggregation as any,
      chart.form.isCumulative
    );
    baseMetrics.meta = {
      ...safeMeta(baseMetrics.meta),
      perProdi: grouped,
    };
  }

  return {
    chartId: chart.id,
    formId: chart.formId,
    type: chart.type,
    title: chart.title,
    priority: chart.priority,
    highlighted: chart.highlighted,
    ...baseMetrics,
    meta: { ...safeMeta(baseMetrics.meta), ...safeMeta(chart.meta) },
  };
}

export async function buildChartPayloadForForm(
  formId: number
): Promise<ChartPayload[]> {
  const charts = await prisma.chartConfig.findMany({
    where: { formId, deletedAt: null },
    include: {
      form: {
        select: {
          id: true,
          title: true,
          denominator: true,
          targets: true,
          aggregation: true,
          isCumulative: true,
        },
      },
    },
  });

  const payloads = await Promise.all(
    charts.map((c) => buildChartPayloadForChartConfig(c.id))
  );

  // filter null kalau ada chartConfig tanpa form
  return payloads.filter((p): p is ChartPayload => p !== null);
}

export async function buildDashboardPayload(): Promise<ChartPayload[]> {
  const charts = await prisma.chartConfig.findMany({
    where: { deletedAt: null },
    include: {
      form: {
        select: {
          id: true,
          denominator: true,
          targets: true,
          title: true,
          aggregation: true,
          isCumulative: true,
        },
      },
    },
    orderBy: [{ highlighted: "desc" }, { priority: "asc" }],
  });

  const payloads = await Promise.all(
    charts.map(async (c) => {
      const target = c.form?.targets[0] ?? null;
      let baseMetrics;

      if (c.form?.aggregation === "SUM") {
        const total = await aggregateMetric(
          c.form.id,
          "SUM",
          c.form.isCumulative
        );
        baseMetrics = buildNumericPayload(
          total,
          c.form.denominator,
          target?.valueNumber ?? undefined,
          target?.satuan ?? undefined
        );
      } else if (c.form?.aggregation === "TARGET_MATCH") {
        const targetMatch = await aggregateMetric(
          c.form.id,
          "TARGET_MATCH",
          c.form.isCumulative
        );
        baseMetrics = buildNumericPayload(
          targetMatch,
          c.form.denominator,
          target?.valueNumber ?? undefined,
          target?.satuan ?? undefined
        );
      } else if (c.form?.aggregation === "COUNT") {
        baseMetrics = await handleCountAggregation(
          c.form.id,
          c.form.isCumulative,
          target ?? undefined,
          c.form.denominator
        );
      } else if (c.form?.aggregation === "RATIO") {
        const { numerator, ratio } = await aggregateRatio(
          c.form.id,
          c.form.isCumulative
        );

        baseMetrics = {
          acceptedCount: numerator, // jumlah respon accepted
          denominator: c.form.denominator,
          progressPercent:
            c.form.denominator && c.form.denominator > 0
              ? Math.min(100, ratio * 100)
              : null,
          meta: {
            target: target?.valueNumber ?? c.form.denominator,
            satuan: target?.satuan ?? "ratio",
          },
        };
      } else {
        baseMetrics = buildNumericPayload(0, c.form?.denominator ?? null);
      }

      const metricField = await prisma.field.findFirst({
        where: { formId: c.form.id, isMetric: true },
      });

      if (metricField) {
        const grouped = await aggregateGroupedValues(
          c.form.id,
          metricField.id,
          "prodi",
          c.form.aggregation as any,
          c.form.isCumulative
        );
        baseMetrics.meta = {
          ...safeMeta(baseMetrics.meta),
          perProdi: grouped,
        };
      }

      return {
        chartId: c.id,
        formId: c.formId,
        type: c.type,
        title: c.title,
        priority: c.priority,
        highlighted: c.highlighted,
        ...baseMetrics,
        meta: { ...safeMeta(baseMetrics.meta), ...safeMeta(c.meta) },
      };
    })
  );

  return payloads;
}

// ---------- aggregator ----------
async function aggregateMetric(
  formId: number,
  aggregation: "SUM" | "TARGET_MATCH",
  isCumulative: boolean
) {
  const metricField = await prisma.field.findFirst({
    where: { formId, isMetric: true },
  });
  if (!metricField) return 0;

  // mapping "TARGET_MATCH" → "MAX"
  const aggFn = aggregation === "TARGET_MATCH" ? "MAX" : aggregation;

  const result = await prisma.$queryRaw<{ value: number }[]>`
    SELECT ${Prisma.raw(aggFn)}((r.data->>${String(
    metricField.id
  )})::numeric) as value
    FROM "Response" r
    WHERE r."formId" = ${formId}
      AND r."status" = 'ACCEPTED'
      AND r."deletedAt" IS NULL
      ${
        isCumulative
          ? Prisma.empty
          : Prisma.sql`AND r."periodId" = (SELECT id FROM "Period" WHERE "isActive" = true LIMIT 1)`
      }
  `;

  return Number(result?.[0]?.value ?? 0);
}

async function aggregateGroupedValues(
  formId: number,
  fieldId: number,
  groupBy: string,
  aggregation: "SUM" | "COUNT" | "TARGET_MATCH" = "SUM",
  isCumulative: boolean = false
): Promise<Record<string, number>> {
  // mapping "TARGET_MATCH" → "MAX"
  const aggFn = aggregation === "TARGET_MATCH" ? "MAX" : aggregation;

  const result = await prisma.$queryRaw<{ group: string; value: number }[]>`
    SELECT r.${Prisma.raw(`"${groupBy}"`)} as group,
           ${Prisma.raw(aggFn)}((r.data->>${String(fieldId)})::numeric) as value
    FROM "Response" r
    WHERE r."formId" = ${formId}
      AND r."status" = 'ACCEPTED'
      AND r."deletedAt" IS NULL
      ${
        isCumulative
          ? Prisma.empty
          : Prisma.sql`AND r."periodId" = (SELECT id FROM "Period" WHERE "isActive" = true LIMIT 1)`
      }
    GROUP BY r.${Prisma.raw(`"${groupBy}"`)}
  `;

  return Object.fromEntries(result.map((r) => [r.group, Number(r.value)]));
}

async function aggregateRatio(
  formId: number,
  isCumulative: boolean
): Promise<{ numerator: number; ratio: number }> {
  const numerator = await prisma.response.count({
    where: {
      formId,
      status: "ACCEPTED",
      deletedAt: null,
      ...(isCumulative
        ? {}
        : {
            periodId: {
              in: await prisma.period
                .findMany({
                  where: { isActive: true },
                  select: { id: true },
                })
                .then((ps) => ps.map((p) => p.id)),
            },
          }),
    },
  });

  const form = await prisma.form.findUnique({
    where: { id: formId },
    select: { denominator: true },
  });

  const denom = form?.denominator ?? 0;
  const ratio = denom > 0 ? numerator / denom : 0;

  return { numerator, ratio };
}

// ---------- COUNT handler ----------
async function handleCountAggregation(
  formId: number,
  isCumulative: boolean,
  target?: {
    valueNumber?: number | null;
    valueString?: string | null;
    satuan?: string | null;
    fieldId?: number | null;
  },
  denominator?: number | null
) {
  // cek apakah ada field metric
  const metricField = await prisma.field.findFirst({
    where: { formId, isMetric: true },
  });

  if (metricField) {
    // kalau ada metric → treat as SUM
    const total = await aggregateMetric(formId, "SUM", isCumulative);
    return buildNumericPayload(
      total,
      denominator ?? null,
      target?.valueNumber ?? undefined,
      target?.satuan ?? undefined
    );
  }

  // kalau target angka
  if (target?.valueNumber !== null && target?.valueNumber !== undefined) {
    const acceptedCount = await prisma.response.count({
      where: { formId, status: "ACCEPTED", deletedAt: null },
    });

    if (target.satuan === "%" && denominator) {
      const percent = (acceptedCount / target.valueNumber) * 100;
      return {
        acceptedCount,
        denominator,
        progressPercent: percent,
        meta: {
          target: target.valueNumber,
          satuan: "%",
        },
      };
    }

    return buildNumericPayload(
      acceptedCount,
      denominator ?? null,
      target.valueNumber,
      target.satuan ?? undefined
    );
  }

  // kalau target string → qualitative
  if (target?.valueString) {
    const prodis = Object.values(ProgramStudi);
    const results = await Promise.all(
      prodis.map(async (prodi) => {
        const targetMatchAccepted = await prisma.response.findFirst({
          where: {
            formId,
            status: "ACCEPTED",
            deletedAt: null,
            prodi,
          },
          orderBy: { createdAt: "desc" },
        });

        let currentValue: string | undefined;
        if (target.fieldId && targetMatchAccepted?.data) {
          const data = targetMatchAccepted.data as Record<string, any>;
          currentValue = String(data[target.fieldId] ?? "");
        }
        return { prodi, current: currentValue };
      })
    );

    return buildQualitativePayload(
      results,
      target.valueString ?? undefined,
      target.satuan ?? undefined
    );
  }

  // fallback
  return buildNumericPayload(0, denominator ?? null);
}
