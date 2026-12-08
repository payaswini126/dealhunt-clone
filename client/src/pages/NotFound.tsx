import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <section className="page narrow center">
      <p className="mono hud">ERROR 404 · CODE NOT IN VAULT</p>
      <h1 className="display">This page <em>expired</em>.</h1>
      <p>Like most coupons on the internet. Ours don’t, though.</p>
      <Link className="btn btn--lime" to="/">Back to Snagly</Link>
    </section>
  );
}
