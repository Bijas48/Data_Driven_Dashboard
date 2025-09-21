import { ProgramStudi } from "../../generated/prisma";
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
  meta?: any;
};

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
    },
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
    acceptedCount: achievedCount, // jumlah prodi yang match
    denominator: total,
    progressPercent: total > 0 ? (achievedCount / total) * 100 : null,
    meta: {
      target,
      satuan: satuan ?? "status",
      achieved: achievedCount === total && total > 0, // true jika semua prodi tercapai
      details: results.map((r) => ({
        prodi: r.prodi,
        current: r.current ?? null,
        achieved: r.current === target,
      })),
    },
  };
}

export async function buildChartPayloadForChartConfig(
  chartConfigId: number
): Promise<ChartPayload | null> {
  const chart = await prisma.chartConfig.findUnique({
    where: { id: chartConfigId },
    include: {
      form: {
        select: { id: true, title: true, denominator: true, targets: true },
      },
    },
  });

  if (!chart || !chart.form) return null;

  const target = chart.form.targets[0] ?? null;
  let baseMetrics;

  if (target?.valueNumber !== null && target?.valueNumber !== undefined) {
    const acceptedCount = await prisma.response.count({
      where: { formId: chart.formId, status: "ACCEPTED", deletedAt: null },
    });
    baseMetrics = buildNumericPayload(
      acceptedCount,
      chart.form.denominator,
      target.valueNumber,
      target.satuan ?? undefined
    );
  } else if (target?.valueString) {
    const prodis = Object.values(ProgramStudi);

    const results = await Promise.all(
      prodis.map(async (prodi) => {
        const latestAccepted = await prisma.response.findFirst({
          where: {
            formId: chart.formId,
            status: "ACCEPTED",
            deletedAt: null,
            prodi,
          },
          orderBy: { createdAt: "desc" },
        });

        let currentValue: string | undefined;
        if (target.fieldId && latestAccepted?.data) {
          const data = latestAccepted.data as Record<string, any>;
          currentValue = String(data[target.fieldId] ?? "");
        }

        return { prodi, current: currentValue };
      })
    );

    baseMetrics = buildQualitativePayload(
      results,
      target.valueString ?? undefined,
      target.satuan ?? undefined
    );
  } else {
    baseMetrics = buildNumericPayload(0, chart.form.denominator);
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

export async function buildDashboardPayload(): Promise<ChartPayload[]> {
  const charts = await prisma.chartConfig.findMany({
    where: { deletedAt: null },
    include: {
      form: {
        select: { id: true, denominator: true, targets: true, title: true },
      },
    },
    orderBy: [{ highlighted: "desc" }, { priority: "asc" }],
  });

  const formIds = [...new Set(charts.map((c) => c.formId))];
  const acceptedCounts = await prisma.response.groupBy({
    by: ["formId"],
    where: { formId: { in: formIds }, status: "ACCEPTED", deletedAt: null },
    _count: { _all: true },
  });
  const countMap = new Map<number, number>();
  acceptedCounts.forEach((r) => countMap.set(r.formId, r._count._all));

  const payloads = await Promise.all(
    charts.map(async (c) => {
      const target = c.form?.targets[0] ?? null;
      let baseMetrics;

      if (target?.valueNumber !== null && target?.valueNumber !== undefined) {
        baseMetrics = buildNumericPayload(
          countMap.get(c.formId) ?? 0,
          c.form?.denominator,
          target.valueNumber,
          target.satuan ?? undefined
        );
      } else if (target?.valueString) {
        const prodis = Object.values(ProgramStudi);

        const results = await Promise.all(
          prodis.map(async (prodi) => {
            const latestAccepted = await prisma.response.findFirst({
              where: {
                formId: c.formId,
                status: "ACCEPTED",
                deletedAt: null,
                prodi,
              },
              orderBy: { createdAt: "desc" },
            });

            let currentValue: string | undefined;
            if (target.fieldId && latestAccepted?.data) {
              const data = latestAccepted.data as Record<string, any>;
              currentValue = String(data[target.fieldId] ?? "");
            }

            return { prodi, current: currentValue };
          })
        );

        baseMetrics = buildQualitativePayload(
          results,
          target.valueString ?? undefined,
          target.satuan ?? undefined
        );
      } else {
        baseMetrics = buildNumericPayload(
          countMap.get(c.formId) ?? 0,
          c.form?.denominator
        );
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
