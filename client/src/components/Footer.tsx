import Logo from './Logo';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="footer__brand"><Logo size={36} /><strong>Snagly</strong></div>
        <p className="footer__note">
          Inspired by <a href="https://dealhunt.se" target="_blank" rel="noreferrer">DealHunt</a> (found on{' '}
          <a href="https://trustmrr.com/startup/dealhunt-se" target="_blank" rel="noreferrer">TrustMRR</a>). This is an
          educational clone by Payaswini N with original code and copy. ZipRide, GoCab, Munchly and the other services are
          made up, and every code is demo data, so none of them work in any real app.
        </p>
        <p className="mono footer__hud">SNAGLY · 2026 EDITION · CLONE NO.007 · EUR · DEMO DATA</p>
      </div>
    </footer>
  );
}
