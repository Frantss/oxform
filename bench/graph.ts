import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CoreBenchReport } from './benchmark.ts';
import type { BrowserBenchReport } from './browser.ts';
import type { BundleResult } from './bundle.ts';
import { formatBytes, formatMs, formatUs, loadBaselineJson } from './stats.ts';

interface ChartRow {
  readonly label: string;
  readonly value: number;
  readonly valueText: string;
  readonly highlight: boolean;
}

interface ChartSection {
  readonly title: string;
  readonly subtitle: string;
  readonly rows: readonly ChartRow[];
}

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const getFlag = (name: string): string | undefined => {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return undefined;
  return process.argv[index + 1];
};

const runJsonScript = <T>(scriptName: string, extraNodeArgs: string[] = []): T => {
  const stdout = execFileSync(process.execPath, [...extraNodeArgs, resolve(here, scriptName), '--json'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(stdout) as T;
};

const renderBar = (ratio: number, maxWidth: number): string => {
  if (ratio <= 0) return '';
  const exact = ratio * maxWidth;
  const full = Math.floor(exact);
  const frac = exact - full;
  let bar = '█'.repeat(full);
  if (frac >= 0.5) bar += '▌';
  else if (full === 0) bar = '▏';
  return bar;
};

const ansi = (code: string, text: string, color: boolean): string => (color ? `\u001B[${code}m${text}\u001B[0m` : text);

const escapeXml = (value: string): string =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const renderSvg = (sections: readonly ChartSection[]): string => {
  const width = 960;
  const padX = 28;
  const labelX = padX + 16;
  const barX = 360;
  const barMaxW = 360;
  const valueX = barX + barMaxW + 14;
  const rowH = 26;
  const sectionHeaderH = 44;
  const sectionPadBottom = 16;
  const sectionGap = 16;

  let y = 64;
  const parts: string[] = [];

  for (const section of sections) {
    const cardH = sectionHeaderH + section.rows.length * rowH + sectionPadBottom;
    const maxVal = Math.max(...section.rows.map(r => r.value), 1);

    parts.push(
      `<rect x="${padX}" y="${y}" width="${width - padX * 2}" height="${cardH}" rx="10" fill="#161b22" stroke="#30363d" stroke-width="1"/>`,
    );
    parts.push(
      `<text x="${labelX}" y="${y + 24}" fill="#e6edf3" font-size="14" font-weight="700">${escapeXml(section.title)}</text>`,
    );
    parts.push(
      `<text x="${width - padX - 16}" y="${y + 24}" fill="#8b949e" font-size="11" text-anchor="end">${escapeXml(section.subtitle)}</text>`,
    );

    let ry = y + sectionHeaderH;
    for (const row of section.rows) {
      const ratio = row.value / maxVal;
      const bw = Math.max(3, Math.round(ratio * barMaxW));
      const fill = row.highlight ? '#3fb950' : '#58a6ff';
      const opacity = row.highlight ? '1' : '0.55';
      const labelColor = row.highlight ? '#e6edf3' : '#b1bac4';
      const labelWeight = row.highlight ? '700' : '400';

      parts.push(
        `<text x="${labelX}" y="${ry + 14}" fill="${labelColor}" font-size="11.5" font-weight="${labelWeight}">${escapeXml(row.label)}</text>`,
      );
      parts.push(`<rect x="${barX}" y="${ry + 3}" width="${barMaxW}" height="14" rx="4" fill="#21262d"/>`);
      parts.push(
        `<rect x="${barX}" y="${ry + 3}" width="${bw}" height="14" rx="4" fill="${fill}" fill-opacity="${opacity}"/>`,
      );
      parts.push(
        `<text x="${valueX}" y="${ry + 14}" fill="${labelColor}" font-size="11" font-weight="${labelWeight}">${escapeXml(row.valueText)}</text>`,
      );
      ry += rowH;
    }

    y += cardH + sectionGap;
  }

  const height = y + 14;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<style>text { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }</style>`,
    `<rect width="${width}" height="${height}" fill="#0d1117"/>`,
    `<text x="${padX}" y="36" fill="#e6edf3" font-size="20" font-weight="700">Oxform — Benchmarks vs Baseline</text>`,
    `<text x="${width - padX}" y="36" fill="#3fb950" font-size="12" font-weight="700" text-anchor="end">■ Current   <tspan fill="#58a6ff" fill-opacity="0.7">■ Baseline</tspan></text>`,
    ...parts,
    `</svg>`,
  ].join('\n');
};

const printSections = (sections: readonly ChartSection[], barWidth: number, color: boolean): void => {
  for (const section of sections) {
    console.log('');
    console.log(`${ansi('1', section.title, color)}  ${ansi('2', section.subtitle, color)}`);
    const labelWidth = Math.max(...section.rows.map(r => r.label.length), 32);
    const maxVal = Math.max(...section.rows.map(r => r.value), 1);
    for (const row of section.rows) {
      const bar = renderBar(row.value / maxVal, barWidth).padEnd(barWidth);
      const label = row.label.padEnd(labelWidth);
      if (row.highlight) {
        console.log(`  ${ansi('1;36', label, color)}  ${ansi('32', bar, color)}  ${ansi('1', row.valueText, color)}`);
      } else {
        console.log(`  ${ansi('2', label, color)}  ${ansi('33', bar, color)}  ${ansi('2', row.valueText, color)}`);
      }
    }
  }
  console.log('');
};

const only = getFlag('--only') ?? 'all';
const svgPath = getFlag('--svg');
const barWidth = Number(getFlag('--bar-width') ?? 32);
const useColor = !process.argv.includes('--no-color') && process.stdout.isTTY !== false;

const baseline = loadBaselineJson<{
  bundle?: BundleResult[];
  core?: CoreBenchReport;
  browser?: BrowserBenchReport;
}>();

const sections: ChartSection[] = [];

if (only === 'all' || only === 'bundle') {
  const bundle = runJsonScript<BundleResult[]>('bundle.ts');
  const baseByName = new Map(baseline?.bundle?.map(b => [b.name, b]) ?? []);
  const rows: ChartRow[] = [];
  for (const item of bundle) {
    rows.push({
      label: item.name,
      value: item.oxformOnly.gzip,
      valueText: `${formatBytes(item.oxformOnly.gzip)} gz (${formatBytes(item.withDeps.gzip)} +deps)`,
      highlight: true,
    });
    const base = baseByName.get(item.name);
    if (base) {
      rows.push({
        label: `  baseline`,
        value: base.oxformOnly.gzip,
        valueText: `${formatBytes(base.oxformOnly.gzip)} gz (${formatBytes(base.withDeps.gzip)} +deps)`,
        highlight: false,
      });
    }
  }
  sections.push({
    title: 'Bundle Size (Oxform only, gzip)',
    subtitle: 'Smaller is better',
    rows,
  });
}

if (only === 'all' || only === 'perf') {
  const core = runJsonScript<CoreBenchReport>('benchmark.ts', ['--expose-gc']);
  const baseByName = new Map(baseline?.core?.benchmarks.map(b => [b.name, b]) ?? []);
  const suites = [...new Set(core.benchmarks.map(b => b.suite))];
  for (const suite of suites) {
    const rows: ChartRow[] = [];
    for (const item of core.benchmarks.filter(b => b.suite === suite)) {
      rows.push({
        label: item.name,
        value: item.avgUs,
        valueText: `${formatUs(item.avgUs)} (${Math.round(item.opsPerSec).toLocaleString()}/s)`,
        highlight: true,
      });
      const base = baseByName.get(item.name);
      if (base) {
        rows.push({
          label: `  baseline`,
          value: base.avgUs,
          valueText: `${formatUs(base.avgUs)} (${Math.round(base.opsPerSec).toLocaleString()}/s)`,
          highlight: false,
        });
      }
    }
    sections.push({
      title: `Core — ${suite}`,
      subtitle: 'Average latency (smaller is better)',
      rows,
    });
  }
}

if (only === 'all' || only === 'browser') {
  const browser = runJsonScript<BrowserBenchReport>('browser.ts');
  const baseByName = new Map(baseline?.browser?.benchmarks.map(b => [b.name, b]) ?? []);
  const rows: ChartRow[] = [];
  for (const item of browser.benchmarks) {
    rows.push({
      label: item.name,
      value: item.medianMs,
      valueText: `${formatMs(item.medianMs)} median (${formatMs(item.p95Ms)} p95)`,
      highlight: true,
    });
    const base = baseByName.get(item.name);
    if (base) {
      rows.push({
        label: `  baseline`,
        value: base.medianMs,
        valueText: `${formatMs(base.medianMs)} median (${formatMs(base.p95Ms)} p95)`,
        highlight: false,
      });
    }
  }
  sections.push({
    title: 'Browser Adapter Rendering',
    subtitle: 'Median commit latency (smaller is better)',
    rows,
  });
}

printSections(sections, barWidth, useColor);

if (svgPath) {
  const resolved = resolve(root, svgPath);
  mkdirSync(dirname(resolved), { recursive: true });
  writeFileSync(resolved, renderSvg(sections), 'utf8');
  console.log(`Wrote comparison graph to ${svgPath}`);
}
