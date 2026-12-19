// Small B+ tree model. Separators copy the minimum key of each right child.
export type Page = { keys: number[]; children: Page[] };
export function buildTree(keys: number[], capacity: number) {
  if (!Number.isInteger(capacity) || capacity < 2) throw new RangeError('每页至少需要两个键');
  let root: Page = { keys: [], children: [] };
  let splits = 0;

  function add(page: Page, key: number): Page | undefined {
    const slot = page.keys.filter(separator => key >= separator).length;
    if (!page.children.length) {
      page.keys.splice(slot, 0, key);
    } else {
      const sibling = add(page.children[slot], key);
      if (sibling) page.children.splice(slot + 1, 0, sibling);
      refresh(page);
    }
    if (page.keys.length <= capacity) return;
    splits++;
    const middle = Math.ceil(page.keys.length / 2);
    if (!page.children.length) return { keys: page.keys.splice(middle), children: [] };
    const right = { keys: [], children: page.children.splice(Math.ceil(page.children.length / 2)) };
    refresh(page);
    refresh(right);
    return right;
  }

  for (const key of new Set(keys)) {
    const right = add(root, key);
    if (right) {
      root = { keys: [], children: [root, right] };
      refresh(root);
    }
  }
  const levels = [[root]];
  while (levels.at(-1)![0].children.length) {
    levels.push(levels.at(-1)!.flatMap(page => page.children));
  }
  return { levels, splits };
}

function refresh(page: Page) {
  page.keys = page.children.slice(1).map(child => {
    while (child.children.length) child = child.children[0];
    return child.keys[0];
  });
}

export function scan(levels: Page[][], low: number, high: number) {
  const visited = new Set<Page>();
  let page = levels[0][0];
  while (page.children.length) {
    visited.add(page);
    page = page.children[page.keys.filter(key => low >= key).length];
  }
  const leaves = levels.at(-1)!;
  const matches: number[] = [];
  for (let i = leaves.indexOf(page); i < leaves.length; i++) {
    const leaf = leaves[i];
    visited.add(leaf);
    matches.push(...leaf.keys.filter(key => key >= low && key <= high));
    if (low === high || leaf.keys.at(-1)! >= high) break;
  }
  return { first: page, visited, matches };
}
