import { defineHastPlugin } from 'satteri';

/**
 * Custom Sätteri HAST plugin that wraps Markdown-generated `<table>` elements
 * inside `<div class="chirpy-table-wrapper">` so wide tables scroll
 * horizontally on narrow viewports without breaking the page layout or
 * altering desktop `display: table` column sizing.
 */
export function satteriResponsiveTables() {
  const wrapped = new WeakSet<object>();

  return defineHastPlugin({
    name: 'satteri-responsive-tables',
    element: [
      {
        filter: ['table'],
        visit(node, ctx) {
          if (wrapped.has(node)) return;
          wrapped.add(node);

          ctx.replaceNode(node, {
            type: 'element' as const,
            tagName: 'div',
            properties: {
              className: ['chirpy-table-wrapper'],
            },
            children: [node],
          });
        },
      },
    ],
  });
}
