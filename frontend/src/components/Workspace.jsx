import Pager, { pageNumber } from "./Pager";
import { useEffect, useState } from "react";
import { BadgeCheck, Building2, ClipboardList, LogOut, Plus, ShieldCheck, UserRound } from "lucide-react";
import { api } from "../services/api";
import { money } from "./Hero";
import "./workspace.css";

function Activity({ title, rows, incoming, pagination, param }) {
  return <section className="panel">
    <h2>{title}</h2>
    {!rows.length && <p>No activity yet.</p>}
    {rows.map(row => <div className="record" key={row._id}>
      <div><strong>{row.title || row.listingId?.title || "Animal listing"}</strong>
        <p>{incoming ? [row.buyerName, row.buyerPhone].join(" · ") : row.city}</p>
      </div>
      {row.contact ? <div>{row.contact}<small>{new Date(row.createdAt).toLocaleDateString()}</small></div>
        : <div>{money(row.price ?? row.amount)}<small>{row.status.replaceAll("_", " ")}</small></div>}
    </div>)}
    <Pager label={title} pagination={pagination} param={param} />
  </section>;
}

function Seller({ farm, data, sell, submit, busy }) {
  const status = farm?.applicationId && farm.verificationStatus;
  return <>
    <section className="panel">
      <div className="row"><h2>{farm?.farmName || "Register your farm"}</h2>
        {status && <span className="state">{status === "verified" ? "Approved" : status}</span>}
      </div>
      {farm?.city && <p>{farm.city}</p>}
      {farm?.note && <p>Reviewer feedback — {farm.note}</p>}
      {status === "pending" ? <p>Your application is waiting for admin review. You can still browse and reserve animals.</p>
        : status === "verified" ? <button className="solid" onClick={sell}><Plus />New listing</button>
        : <form onSubmit={event => submit(event, "apply")}>
          <p>Submit your farm for review. Once approved, your farm name and city will appear on every listing.</p>
          <label>Farm name<input name="farmName" required maxLength="80" defaultValue={farm?.farmName} /></label>
          <label>City<input name="city" required maxLength="60" defaultValue={farm?.city} /></label>
          <button className="solid" disabled={busy}>Submit for review</button>
        </form>}
    </section>
    {status === "verified" && <>
      <Activity title="My listings" rows={data.listings} pagination={data.pagination.listings} param="listings" />
      <Activity title="Incoming reservations" rows={data.incoming} pagination={data.pagination.incoming} param="incoming" incoming />
      <Activity title="Buyer inquiries" rows={data.inquiries} pagination={data.pagination.inquiries} param="inquiries" />
    </>}
  </>;
}

function Reviews({ rows, submit, busy }) {
  return <>
    <section className="panel">
      <h2>Seller applications</h2>
      <p>{rows.length ? "Check the farm details independently before approval. Sellers can read your feedback." : "No applications waiting for review."}</p>

      <button onClick={() => location.reload()}>Refresh queue</button>
    </section>
    {rows.map(({ _id, name, email, sellerProfile: farm }) =>
      <section className="panel" key={farm.applicationId}>
        <h2>{farm.farmName}</h2>
        <p>{farm.city} · {new Date(farm.submittedAt).toLocaleDateString()}</p>
        <p>{name} · {email}</p>
        <form onSubmit={event => submit(event, "reviews")}>
          <input type="hidden" name="sellerId" value={_id} />
          <input type="hidden" name="applicationId" value={farm.applicationId} />
          <label>Decision<select name="decision" required defaultValue="">
            <option disabled value="">Choose a decision</option>
            <option value="verified">Approve farm</option><option value="rejected">Reject application</option>
          </select></label>
          <label>Feedback (required for rejection)<input name="note" maxLength="240" /></label>
          <button className="solid" disabled={busy}>Save decision</button>
        </form>
      </section>)}
  </>;
}

export default function Workspace({ user, path, sell }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const admin = user.role === "admin";
  const reviewing = path === "/admin";
  const selling = path === "/seller";
  const denied = (reviewing && !admin) || (selling && admin);
  useEffect(() => {
    if (denied) return;
    let active = true;
    const params = new URLSearchParams(location.search);
    const query = new URLSearchParams();
    const keys = reviewing ? ["page"] : selling ? ["listings", "incoming", "inquiries"] : ["orders"];
    for (const key of keys) query.set(key, pageNumber(params.get(key)));
    api.workspace(reviewing ? "reviews" : "activity", query)
      .then(result => {
        if (!active) return;
        const canonical = new URLSearchParams();
        for (const key of keys) {
          const { page } = result.pagination[key];
          if (page > 1) canonical.set(key, page);
        }
        history.replaceState(null, "", path + (canonical.size ? "?" + canonical : ""));
        setData(result);
      })
      .catch(err => { if (active && err.status === 401) location.replace(reviewing ? "/admin" : "/login");
        else if (active) setError(err.message); });
    return () => { active = false; };
  }, [denied, reviewing, user.id, selling, path]);

  async function submit(event, action) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      if (action === "logout") {
        await api.auth(admin ? "admin/logout" : "logout", {});
        location.replace(admin ? "/admin" : "/login");
      } else {
        await api.updateWorkspace(action, values, user.id);
        location.reload();
      }
    } catch (err) {
      if (err.status === 401) return location.reload();
      setError(err.message);
      setBusy(false);
      window.scrollTo(0, 0);
    }
  }

  return <div className="wrap workspace">
    <aside>
      <div className="identity"><b>{user.name.slice(0, 1).toUpperCase()}</b>
        <div><strong>{user.name}</strong><small>{user.role}</small></div>
      </div>
      {!admin && <a href="/account" aria-current={path === "/account" ? "page" : undefined}><UserRound />My account</a>}
      {admin ? <a href="/admin" aria-current={reviewing ? "page" : undefined}><ShieldCheck />Admin review</a>
        : <a href="/seller" aria-current={selling ? "page" : undefined}><Building2 />Seller center</a>}
      <a href="/#explore"><ClipboardList />Browse livestock</a>
      <form onSubmit={event => submit(event, "logout")}><button disabled={busy}><LogOut />Log out</button></form>
    </aside>
    <div>
      <div className="eyebrow">Online Airtel</div>
      <h1>{denied ? "Access restricted" : reviewing ? "Admin review" : selling ? "Seller center" : "My account"}</h1>
      {error && <p role="alert">{error} <button onClick={() => location.reload()}>Reload</button></p>}
      {denied ? <p>This section is unavailable for your account type.</p>
        : !data ? !error && <p role="status">Loading…</p>
        : reviewing ? <><Reviews rows={data.pending} submit={submit} busy={busy} /><Pager label="Seller reviews" pagination={data.pagination.page} /></>
        : selling ? <Seller farm={user.sellerProfile} {...{ data, submit, busy, sell }} />
        : <>
          <section className="panel">
            <div className="row"><h2>Profile</h2><span className="state"><BadgeCheck />Email verified</span></div>
            <dl><dt>Full name</dt><dd>{user.name}</dd><dt>Email</dt><dd>{user.email}</dd>
              <dt>Account type</dt><dd>{user.role === "seller" ? "Seller" : admin ? "Admin" : "Buyer"}</dd></dl>
          </section>
          <Activity title="My reservations" rows={data.orders} pagination={data.pagination.orders} param="orders" />
        </>}
    </div>
  </div>;
}
