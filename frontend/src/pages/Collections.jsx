import { Link } from 'react-router-dom'
import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile from '../hooks/useProfile'
import './Collections.css'

const collections = [
  { name: 'Premium', eyebrow: 'THE PREMIUM EDIT', description: 'Explore Loura’s premium pieces, selected for refined details and timeless everyday style.', path: '/shop?collection=Premium', image: '/images/gf.jpg' },
  { name: 'Trending', eyebrow: 'THE MOMENT', description: 'Discover the rings making a statement with modern details and timeless Loura craftsmanship.', path: '/shop?collection=Trending', image: '/images/cd.jpg' },
  { name: 'Occasion Wear', eyebrow: 'MADE TO CELEBRATE', description: 'Find a special piece for celebrations, meaningful moments, and evenings worth remembering.', path: '/shop?collection=Occasion%20Wear', image: '/images/ef.jpg', offerTag: 'SPECIAL OFFER' },
]

export default function Collections() {
  const { profileImage, initial } = useProfile()
  const isLoggedIn = Boolean(localStorage.getItem('token'))

  return (
    <div className="collections-page">
      <Navbar isLoggedIn={isLoggedIn} profileImage={profileImage} initial={initial} />
      <header className="collections-hero">
        <p>CURATED FOR YOU</p>
        <h1>Explore Our Collections</h1>
        <span>Find a collection that matches your style and occasion.</span>
      </header>
      <main className="collections-content">
        <div className="collections-grid">
          {collections.map(collection => (
            <article className="collection-card" key={collection.name}>
              <div className="collection-image-wrap">
                <img className="collection-image" src={collection.image} alt={`${collection.name} rings`} />
                {collection.offerTag && <span className="collection-offer-tag">{collection.offerTag}</span>}
              </div>
              <div className="collection-card-content">
                <span className="collection-eyebrow">{collection.eyebrow}</span>
                <h2>{collection.name}</h2>
                <p>{collection.description}</p>
                <Link className="collection-cta" to={collection.path}>Explore <span aria-hidden="true">→</span></Link>
              </div>
            </article>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
