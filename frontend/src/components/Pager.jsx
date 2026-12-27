export function pageNumber(value) {
  return /^[1-9]\d{0,4}$/.test(value) ? Number(value) : 1;
}

export default function Pager({ pagination, label, param = "page", navigate }) {
  if (!pagination || pagination.pages <= 1) return null;
  const { pages, page } = pagination;
  function control(target, title) {
    const url = new URL(location.href);
    if (target === 1) url.searchParams.delete(param);
    else url.searchParams.set(param, target);
    if (navigate) url.hash = "explore";
    return <a href={url.pathname + url.search + url.hash} onClick={event => {
      if (!navigate || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(target);
    }}>{title}</a>;
  }
  return <nav className="pager" aria-label={label + " pages"}>
    {page > 1 ? control(page - 1, "Previous") : <span aria-disabled="true">Previous</span>}
    <strong aria-live="polite">Page {page} of {pages}</strong>
    {page < pages ? control(page + 1, "Next") : <span aria-disabled="true">Next</span>}
  </nav>;
}
