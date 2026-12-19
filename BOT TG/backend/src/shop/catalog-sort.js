export const sortCatalogItems = (items, sort) => {
  const sorted = [...items];
  if (sort === 'newest') sorted.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  if (sort === 'price_asc') sorted.sort((a, b) => (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY));
  if (sort === 'price_desc') sorted.sort((a, b) => (b.price ?? Number.NEGATIVE_INFINITY) - (a.price ?? Number.NEGATIVE_INFINITY));
  if (sort === 'in_stock') sorted.sort((a, b) => Number(b.inStock === true) - Number(a.inStock === true));
  if (sort === 'stock_desc') sorted.sort((a, b) => (b.stockQty ?? Number.NEGATIVE_INFINITY) - (a.stockQty ?? Number.NEGATIVE_INFINITY));
  return sorted;
};
