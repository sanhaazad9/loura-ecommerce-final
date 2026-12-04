import { Link } from 'react-router-dom'
import './SiteFooter.css'

function SiteFooter() {
  return (
    <footer className="site-footer">
      <span className="site-footer-copy">© 2026 Loura. All rights reserved.</span>
      <nav className="site-footer-links" aria-label="Footer">
        <Link to="/contact">Contact Us</Link>
        <Link to="/about">About Us</Link>
        <Link to="/faq">FAQ</Link>
      </nav>
      <Link to="/" className="site-footer-logo">LOURA</Link>
    </footer>
  )
}

export default SiteFooter
