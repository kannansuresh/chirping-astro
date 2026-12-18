import { describe, expect, test } from 'bun:test';
import { markdownToHtml, mdxToJs } from 'satteri';
import { satteriAlert } from './satteri-alert';
import { satteriAsHTML } from './satteri-ashtml';
import { satteriMermaid } from './satteri-mermaid';
import { satteriResponsiveTables } from './satteri-responsive-tables';

const mdastPlugins = [satteriAlert(), satteriAsHTML(), satteriMermaid()];
const hastPlugins = [satteriResponsiveTables()];

describe('satteri plugins in Markdown (.md)', () => {
  test('renders alert blocks to daisyUI HTML', () => {
    const src = [
      '```alert',
      'type: info',
      'title: Hello {world}',
      'description: Body with {literal} braces',
      '```',
    ].join('\n');

    const { html } = markdownToHtml(src, { mdastPlugins });
    expect(html).toContain('<div role="alert" class="alert alert-info');
    expect(html).toContain('Hello {world}');
    expect(html).toContain('Body with {literal} braces');
  });

  test('renders ashtml blocks to raw HTML', () => {
    const src = ['```ashtml', '<div class="custom-box">Raw {content}</div>', '```'].join('\n');

    const { html } = markdownToHtml(src, { mdastPlugins });
    expect(html).toContain('<div class="custom-box">Raw {content}</div>');
  });

  test('renders mermaid blocks to chirpy-mermaid-wrapper HTML', () => {
    const src = ['```mermaid', 'flowchart TD', '  A[Start] --> B{Decision}', '```'].join('\n');

    const { html } = markdownToHtml(src, { mdastPlugins });
    expect(html).toContain('<div class="chirpy-mermaid-wrapper" data-mermaid-src="flowchart TD');
    expect(html).toContain('<div class="chirpy-mermaid">flowchart TD');
    expect(html).toContain('A[Start] --&gt; B{Decision}');
  });

  test('wraps markdown tables in chirpy-table-wrapper div', () => {
    const src = ['| Prop | Default |', '| ---- | ------- |', '| `id` | `""`    |'].join('\n');

    const { html } = markdownToHtml(src, { mdastPlugins, hastPlugins });
    expect(html).toContain('<div class="chirpy-table-wrapper"><table>');
    expect(html).toContain('</table></div>');
  });
});

describe('satteri plugins in MDX (.mdx)', () => {
  test('compiles alert blocks without raw-html error and keeps braces literal', () => {
    const src = [
      '```alert',
      'type: warning',
      'title: Watch {out}',
      'description: Keep {braces} literal',
      '```',
    ].join('\n');

    const { code } = mdxToJs(src, { mdastPlugins, jsx: true });
    expect(code).toContain('role="alert"');
    expect(code).toContain('alert alert-warning');
    expect(code).toContain('{"Watch "}{"{"}{"out"}{"}"}');
    expect(code).toContain('{"Keep "}{"{"}{"braces"}{"}"}{" literal"}');
  });

  test('compiles ashtml blocks without raw-html error and keeps braces literal', () => {
    const src = ['```ashtml', '<div class="custom-box">Raw {content}</div>', '```'].join('\n');

    const { code } = mdxToJs(src, { mdastPlugins, jsx: true });
    expect(code).toContain('class="custom-box"');
    expect(code).toContain('{"Raw "}{"{"}{"content"}{"}"}');
  });

  test('compiles mermaid blocks without raw-html error and keeps braces literal', () => {
    const src = ['```mermaid', 'flowchart TD', '  A[Start] --> B{Decision}', '```'].join('\n');

    const { code } = mdxToJs(src, { mdastPlugins, jsx: true });
    expect(code).toContain('class="chirpy-mermaid-wrapper"');
    expect(code).toContain('data-mermaid-src="flowchart TD');
    expect(code).toContain('class="chirpy-mermaid"');
    expect(code).toContain('{"{"}{"Decision"}{"}"}');
  });

  test('wraps markdown tables in chirpy-table-wrapper in MDX', () => {
    const src = ['| Prop | Default |', '| ---- | ------- |', '| `id` | `""`    |'].join('\n');

    const { code } = mdxToJs(src, { mdastPlugins, hastPlugins, jsx: true });
    expect(code).toContain('className="chirpy-table-wrapper"');
    expect(code).toContain('<_components.table>');
  });
});
