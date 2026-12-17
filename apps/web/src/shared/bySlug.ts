/** Keys files by name without folder or extension: `../assets/products/kurama.jpg` → `kurama`. */
export function bySlug<T>(files: Record<string, T>): Map<string, T> {
  const map = new Map<string, T>();
  for (const [path, file] of Object.entries(files)) {
    const slug = path.replace(/^.*\/|\.\w+$/g, '');
    if (map.has(slug))
      throw new Error(`Two product photos are named "${slug}" (${path}); keep one.`);
    map.set(slug, file);
  }
  return map;
}
