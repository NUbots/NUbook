/**
 * A remark plugin that renames `<cite>` JSX elements in MDX to `<Cite>`, so that they are
 * rendered with our custom Cite component. MDX 2 only swaps elements generated from Markdown
 * syntax for provider components, not lowercase JSX elements written directly in the MDX.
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
