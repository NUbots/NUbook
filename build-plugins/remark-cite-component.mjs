/**
 * This is a remark plugin that renames `<cite>` elements in MDX to `<Cite>`, so they are rendered with our Cite component. MDX only replaces elements created from Markdown syntax with provider components, not elements written as JSX.
 */
export default function remarkCiteComponent() {
  return (tree) => {
    visit(tree)
  }
}

function visit(node) {
  if (
    (node.type === 'mdxJsxTextElement' || node.type === 'mdxJsxFlowElement') &&
    node.name === 'cite'
  ) {
    node.name = 'Cite'
  }

  for (const child of node.children ?? []) {
    visit(child)
  }
}
