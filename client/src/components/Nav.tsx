import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { withTransition } from '../lib/motion';
import Logo from './Logo';

export default function Nav() {
  const [small, setSmall] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const on = () => setSmall(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const go = (to: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    withTransition(() => navigate(to));
  };
  return (
    <header className={`nav ${small ? 'nav--small' : ''}`}>
      <a href="/" className="nav__brand" onClick={go('/')} aria-label="Snagly home">
        <Logo /> <span>Snagly</span>
      </a>
      <nav aria-label="Main">
        <ul className="nav__links">
          <li><a href="/#pricing" onClick={go('/#pricing')}>Pricing</a></li>
          <li><NavLink to="/status" onClick={go('/status')}>Code status</NavLink></li>
          <li><NavLink to="/app" className="pill pill--ink" onClick={go('/app')}>My codes</NavLink></li>
        </ul>
      </nav>
    </header>
  );
}
