import { Link } from 'react-router-dom'
import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile from '../hooks/useProfile'
import './Home.css'

const categories = [
  {
    name: 'Women',
    image: '/images/women1.jpg',
    path: '/shop?category=women',
    description: 'Elegant rings for every style.',
  },
  {
    name: 'Men',
    image: '/images/men1.jpg',
    path: '/shop?category=men',
    description: 'Timeless designs with character.',
  },
  {
    name: 'Couple',
    image: '/images/couple1.jpg',
    path: '/shop?category=couple',
    description: 'Two rings, one special connection.',
  },
]

const collections = [
  {
    name: 'Premium',
    eyebrow: 'THE PREMIUM EDIT',
    description:
      'Explore Loura’s premium pieces, selected for refined details and timeless everyday style.',
    image: '/images/gf.jpg',
    path: '/shop?collection=Premium',
  },
  {
    name: 'Trending',
    eyebrow: 'THE MOMENT',
    description:
      'Discover the rings making a statement with modern details and timeless Loura craftsmanship.',
    image: '/images/cd.jpg',
    path: '/shop?collection=Trending',
  },
  {
    name: 'Occasion Wear',
    eyebrow: 'MADE TO CELEBRATE',
    description:
      'Find a special piece for celebrations, meaningful moments, and evenings worth remembering.',
    image: '/images/ef.jpg',
    path: '/shop?collection=Occasion%20Wear',
    offerTag: 'SPECIAL OFFER',
  },
]

export default function Home() {
  const { profileImage, initial } = useProfile()
  const isLoggedIn = Boolean(localStorage.getItem('token'))

  return (
    <div className="home-page">

      {/* NAVBAR */}
      <Navbar
        isLoggedIn={isLoggedIn}
        profileImage={profileImage}
        initial={initial}
      />

      <main>

        {/* HERO SECTION */}
        <section className="home-hero">

          <div className="home-hero-content">
            <span className="home-hero-eyebrow">
              THE ART OF ELEGANCE
            </span>

            <h1>
              Jewellery That
              <br />
              Tells Your Story.
            </h1>

            <p>
              Discover timeless rings crafted to celebrate your
              individuality, your style, and every meaningful moment.
            </p>

            <Link to="/shop" className="home-shop-button">
              Shop Now <span>→</span>
            </Link>
          </div>

          <div className="home-hero-image">
            <img
              src="/images/homee.jpg"
              alt="Elegant Loura ring collection"
            />
          </div>

        </section>

        {/* CATEGORIES */}
        <section className="home-categories">

          <div className="home-section-heading">
            <span>FIND YOUR STYLE</span>
            <h2>Our Categories</h2>
            <p>Explore collections designed for everyone.</p>
          </div>

          <div className="home-category-grid">

            {categories.map((category) => (
              <article className="home-category-card" key={category.name}>

                <Link
                  to={category.path}
                  className="home-category-image"
                >
                  <img
                    src={category.image}
                    alt={`${category.name} rings`}
                    loading="lazy"
                  />
                </Link>

                <div className="home-category-content">
                  <h3>{category.name}</h3>
                  <p>{category.description}</p>

                  <Link
                    to={category.path}
                    className="home-category-link"
                  >
                    Explore <span>→</span>
                  </Link>
                </div>

              </article>
            ))}

          </div>
        </section>

        {/* COLLECTIONS */}
        <section className="home-collections">

          <div className="home-section-heading">
            <span>CURATED FOR YOU</span>
            <h2>Our Collections</h2>
            <p>Discover something special for every moment.</p>
          </div>

          <div className="home-collection-grid">

            {collections.map((collection) => (
              <article
                className="home-collection-card"
                key={collection.name}
              >

                <Link
                  to={collection.path}
                  className="home-collection-image"
                >
                  {collection.offerTag && <span className="home-collection-offer-tag">{collection.offerTag}</span>}
                  <img
                    src={collection.image}
                    alt={`${collection.name} collection`}
                    loading="lazy"
                  />
                </Link>

                <div className="home-collection-content">

                  <span className="home-collection-eyebrow">
                    {collection.eyebrow}
                  </span>

                  <h3>{collection.name}</h3>

                  <p>{collection.description}</p>

                  <Link
                    to={collection.path}
                    className="home-category-link"
                  >
                    Explore <span>→</span>
                  </Link>

                </div>

              </article>
            ))}

          </div>
        </section>

      </main>

      {/* FOOTER */}
      <SiteFooter />

    </div>
  )
}
