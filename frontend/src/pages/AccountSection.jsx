import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Package, TicketPercent, Wallet, RefreshCw, Search, MapPin, CreditCard, ChevronDown, RotateCcw, Copy, Check } from 'lucide-react'

import AccountSidebar from './components/AccountSidebar'
import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile from '../hooks/useProfile'
import './AccountSection.css'

const sections = {
  coupons: {
    title: 'My Coupons',
    description: 'Your available offers will appear here.',
    empty: 'No coupons available',
    icon: TicketPercent,
  },
  wallet: {
    title: 'My Wallet',
    description: 'Your wallet balance and activity will appear here.',
    empty: 'Your wallet is empty',
    icon: Wallet,
  },
  orders: {
    title: 'My Orders',
    description: 'Track your purchases and order history here.',
    empty: 'No orders yet',
    icon: Package,
  },
}

const deliverySteps = [
  ['placed', 'Placed'],
  ['delivered', 'Delivered'],
]

export default function AccountSection() {
  const { section } = useParams()
  const navigate = useNavigate()
  const { profile, profileImage, initial } = useProfile()

  const token = localStorage.getItem('token')
  const page = sections[section]

  const [orders, setOrders] = useState([])
  const [returnRequests, setReturnRequests] = useState([])
  const [refunds, setRefunds] = useState([])
  const [walletData, setWalletData] = useState({ balance: '0.00', transactions: [] })
  const [coupons, setCoupons] = useState([])
  const [couponsLoading, setCouponsLoading] = useState(false)
  const [couponsError, setCouponsError] = useState('')
  const [copiedCoupon, setCopiedCoupon] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [expandedOrder, setExpandedOrder] = useState(null)
  const [ordersReloadKey, setOrdersReloadKey] = useState(0)
  const [orderAction, setOrderAction] = useState(null)
  const [actionReason, setActionReason] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionItemId, setActionItemId] = useState('')
  const [actionQuantity, setActionQuantity] = useState(1)
  const [cancelEntireOrder, setCancelEntireOrder] = useState(false)

  useEffect(() => {
    if (!token) navigate('/login', { replace: true })
    else if (!page) navigate('/profile', { replace: true })
  }, [navigate, token, page])

  // FETCH CUSTOMER ORDERS
  useEffect(() => {
    if (section !== 'orders' || !token) return

    const fetchOrders = async () => {
      setLoading(true)
      setError('')

      try {
        const headers = {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        }
        let nextUrl = 'http://127.0.0.1:8000/api/orders/my-orders/'
        const allOrders = []

        while (nextUrl) {
          const response = await fetch(nextUrl, { method: 'GET', headers })
          if (!response.ok) throw new Error(`Failed to fetch orders (${response.status})`)

          const data = await response.json()
          allOrders.push(...(Array.isArray(data) ? data : (data.results || [])))
          nextUrl = Array.isArray(data) ? null : data.next
        }

        setOrders(allOrders)
        const [returnsResponse, refundsResponse] = await Promise.all([
          fetch('http://127.0.0.1:8000/api/orders/my-return-requests/', { headers }),
          fetch('http://127.0.0.1:8000/api/orders/my-refunds/', { headers }),
        ])
        const [returnsData, refundsData] = await Promise.all([
          returnsResponse.ok ? returnsResponse.json() : Promise.resolve([]),
          refundsResponse.ok ? refundsResponse.json() : Promise.resolve([]),
        ])
        setReturnRequests(Array.isArray(returnsData) ? returnsData : returnsData.results || [])
        setRefunds(Array.isArray(refundsData) ? refundsData : refundsData.results || [])
      } catch (err) {
        console.error('My Orders error:', err)
        setError('Unable to load your orders. Please try again.')
      } finally {
        setLoading(false)
      }
    }

    fetchOrders()
  }, [section, token, ordersReloadKey])

  useEffect(() => {
    if (section !== 'coupons' || !token) return
    const fetchCoupons = async () => {
      setCouponsLoading(true)
      setCouponsError('')
      try {
        const response = await fetch('http://127.0.0.1:8000/api/coupons/available/', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.detail || data.error || data.message || 'Unable to load coupons.')
        setCoupons(Array.isArray(data) ? data : data.results || [])
      } catch (err) {
        setCouponsError(err.message || 'Unable to load coupons.')
      } finally {
        setCouponsLoading(false)
      }
    }
    fetchCoupons()
  }, [section, token, ordersReloadKey])

  useEffect(() => {
    if (section !== 'wallet' || !token) return
    const fetchWallet = async () => {
      setLoading(true)
      setError('')
      try {
        const response = await fetch('http://127.0.0.1:8000/api/orders/my-wallet/', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || data.detail || 'Unable to load your wallet.')
        setWalletData(data)
      } catch (err) {
        setError(err.message || 'Unable to load your wallet.')
      } finally {
        setLoading(false)
      }
    }
    fetchWallet()
  }, [section, token, ordersReloadKey])

  if (!page) return null

  const Icon = page.icon

  const formatDate = (date) => {
    if (!date) return '—'

    return new Date(date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  }

  const formatPrice = (price) =>
    `₹${Number(price || 0).toLocaleString('en-IN')}`

  async function copyCoupon(code) {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCoupon(code)
      window.setTimeout(() => setCopiedCoupon(current => current === code ? '' : current), 1800)
    } catch {
      setCouponsError('Could not copy the code. Please select and copy it manually.')
    }
  }

  const getOrderImage = (image) => {
    if (!image) return ''
    if (/^(https?:)?\/\//i.test(image)) return image
    return `http://127.0.0.1:8000/${image.replace(/^\//, '')}`
  }

  const getStatusClass = (status) =>
    (status || 'pending').toLowerCase().replaceAll('_', '-')

  async function submitOrderAction(event) {
  event.preventDefault()
  if (!orderAction) return

  const { order, action } = orderAction

  if (action === 'return' && !actionReason.trim()) {
    setActionError('Please tell us why you would like to return this order.')
    return
  }

  // Validate selected item before sending request
  if (!cancelEntireOrder && (!actionItemId || Number(actionItemId) <= 0)) {
    setActionError('Please select a valid product.')
    return
  }

  setActionBusy(true)
  setActionError('')

  try {
    const payload = {
      reason: actionReason.trim() || (
        action === 'cancel' ? 'Cancelled by customer' : ''
      ),
      ...(!cancelEntireOrder
        ? {
            item_id: Number(actionItemId),
            quantity: Number(actionQuantity),
          }
        : {}),
    }

    console.log('CANCEL DEBUG:', {
      cancelEntireOrder,
      actionItemId,
      actionQuantity,
      payload,
    })

    const response = await fetch(
      `http://127.0.0.1:8000/api/orders/${action === 'cancel' ? 'cancel-order' : 'return-order'}/${order.id}/`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    )

    const data = await response.json().catch(() => ({}))

    console.log('SERVER RESPONSE:', data)

    if (!response.ok) {
      throw new Error(data.error || data.detail || 'We could not submit this request.')
    }

    setOrderAction(null)
    setActionReason('')
    setActionItemId('')
    setActionQuantity(1)
    setCancelEntireOrder(false)
    setOrdersReloadKey(value => value + 1)

  } catch (err) {
    setActionError(err.message || 'We could not submit this request.')
  } finally {
    setActionBusy(false)
  }
}

  function openOrderAction(order, action) {
  setActionReason('')
  setActionError('')

  const status = (order.order_status || '').toLowerCase()

  const canCancelItems =
    action !== 'cancel' ||
    ['pending', 'confirmed'].includes(status)

  const availableItems = (order.items || []).filter(
    item => getActionableQuantity(order, item, action) > 0
  )

  setActionItemId(String(availableItems[0]?.id || ''))
  setActionQuantity(1)

  // After dispatch, only full cancellation is allowed.
  setCancelEntireOrder(action === 'cancel' && !canCancelItems)

  setOrderAction({ order, action })
}

  function getActionableQuantity(order, item, action) {
    const used = action === 'return'
      ? returnRequests.filter(entry => Number(entry.order) === Number(order.id) && Number(entry.order_item) === Number(item.id) && ['pending', 'approved'].includes(entry.status)).reduce((sum, entry) => sum + Number(entry.quantity || 0), 0)
      : 0
    return Math.max(0, Number(item.quantity || 0) - Number(item.cancelled_quantity || 0) - Number(item.returned_quantity || 0) - used)
  }

  const matchesOrder = (order) => {
    const status = (order.order_status || '').toLowerCase()
    const matchesFilter = filter === 'all' || (filter === 'active' ? !['delivered', 'cancelled'].includes(status) : status === filter)
    const orderNumber = String(order.order_number || order.id || '').toLowerCase()
    const visibleOrderNumber = orderNumber.slice(0, 8)
    const date = order.order_date || order.created_at
    const queryText = query.trim().toLowerCase().replace(/^#/, '')
    const searchText = [
      orderNumber,
      visibleOrderNumber,
      String(order.id || ''),
      status.replaceAll('_', ' '),
      order.payment_status || '',
      date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '',
      ...(order.items || []).map(item => item.product_name || ''),
    ].join(' ').toLowerCase()
    return matchesFilter && searchText.includes(queryText)
  }

  return (
    <div className="profile-page">
      <Navbar
        isLoggedIn={Boolean(token)}
        profileImage={profileImage}
        initial={initial}
      />

      <main className="account-section-main">
        <div className="profile-title-row">
          <div>
            <span className="profile-gold-dot" />
            <h1>{page.title}</h1>
            <p>{section === 'orders' ? 'A little history of the pieces you love.' : page.description}</p>
          </div>
        </div>

        <div className="profile-layout">
          <AccountSidebar
            name={profile?.username || 'Your account'}
            avatar={profileImage}
            activePage={section}
          />

          {/* MY ORDERS */}
          {section === 'orders' ? (
            <section className="my-orders-section">

              {!loading && !error && orders.length > 0 && <>
                <div className="orders-welcome"><div><span>YOUR LOURA JOURNEY</span><h2>Every order, all in one place.</h2><p>Keep an eye on delivery and revisit your favourite finds.</p></div><Package size={34} strokeWidth={1.2} /></div>
                <div className="orders-toolbar"><label className="orders-search"><Search size={17}/><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search order #, product, date or status" aria-label="Search orders by order number, product, date, or status" autoComplete="off" /></label><div className="orders-filters" role="group" aria-label="Filter orders">{['all','active','delivered','cancelled'].map(option => <button key={option} className={filter===option?'active':''} onClick={() => setFilter(option)}>{option === 'all' ? 'All orders' : option[0].toUpperCase()+option.slice(1)}</button>)}</div></div>
              </>}

              {loading && (
                <div className="orders-message">
                  <RefreshCw size={22} className="orders-spin" />
                  <p>Loading your orders...</p>
                </div>
              )}

              {error && (
                <div className="orders-message orders-error">
                  <p>{error}</p>
                  <button type="button" onClick={() => setOrdersReloadKey(value => value + 1)}>
                    Try Again
                  </button>
                </div>
              )}

              {!loading && !error && orders.length === 0 && (
                <div className="account-section-empty">
                  <Package size={36} strokeWidth={1.5} />
                  <h2>No orders yet</h2>
                  <p>Your Loura purchases will appear here.</p>
                  <button
                    className="orders-shop-button"
                    onClick={() => navigate('/shop')}
                  >
                    Explore Jewellery
                  </button>
                </div>
              )}

              {!loading && !error && orders.length > 0 && (
                <div className="my-orders-list">
                  {orders.filter(matchesOrder).map((order) => (
                    <article className="my-order-card" key={order.id}>

                      <div className="my-order-header">
                        <div>
                          <span className="my-order-label">ORDER PLACED {formatDate(order.order_date || order.created_at)}</span>
                          <h3>#{String(order.order_number || order.id).slice(0, 8).toUpperCase()}</h3>
                        </div>

                        <span
                          className={`my-order-status ${getStatusClass(
                            order.order_status
                          )}`}
                        >
                          {(order.order_status || 'pending')
                            .replaceAll('_', ' ')
                            .toLowerCase()}
                        </span>
                      </div>

                      {order.order_status === 'cancelled' ? <div className="order-delivery-cancelled">This order was cancelled.</div> : <div className={`order-delivery-progress${order.order_status === 'delivered' ? ' delivered' : ''}`} aria-label={`Delivery status: ${String(order.order_status || 'pending').replaceAll('_',' ')}`}>
                        {deliverySteps.map(([step, label], index) => {
                          const delivered = order.order_status === 'delivered'
                          const complete = step === 'placed' || delivered
                          const current = (step === 'delivered' && delivered) || (step === 'placed' && !delivered)
                          return <div className={`delivery-step${complete ? ' complete' : ''}${current ? ' current' : ''}`} key={step}><span className="delivery-step-dot"/><small>{label}</small></div>
                        })}
                      </div>}

                      <div className="my-order-info">
                        <p>
                          <span>Items</span>
                          <strong>{(order.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0)} {(order.items || []).length === 1 ? 'piece' : 'pieces'}</strong>
                        </p>

                        <p>
                          <span>Payment</span>
                          <strong>
                            {(order.payment_method || '—').replaceAll('_',' ').toUpperCase()} · {(order.payment_status || 'pending').replaceAll('_',' ')}
                          </strong>
                        </p>

                        <p>
                          <span>Total</span>
                          <strong>{formatPrice(order.total_amount)}</strong>
                        </p>
                      </div>

                      <div className="order-items-preview">{(order.items || []).slice(0, 3).map(item => {
                        const itemReturns = returnRequests.filter(entry => Number(entry.order) === Number(order.id) && Number(entry.order_item) === Number(item.id))
                        const latestReturn = itemReturns[0]
                        const remaining = getActionableQuantity(order, item, 'cancel')
                        return <div className="order-product" key={item.id}><div className="order-product-image"><Package className="order-product-fallback" size={24}/>{item.product_image && <img src={getOrderImage(item.product_image)} alt={item.product_name} onError={event => { event.currentTarget.style.display = 'none' }} />}</div><div className="order-product-copy"><strong>{item.product_name}</strong><span>Qty {item.quantity} · {formatPrice(item.price)}{remaining < item.quantity ? ` · ${remaining} available` : ''}</span>{latestReturn && <small className={`customer-return-status ${getStatusClass(latestReturn.status)}`}>Return {latestReturn.status}</small>}{item.product && <button type="button" className="order-product-details-button" onClick={() => navigate(`/product/${item.product}`)}>View details</button>}</div></div>
                      })}{(order.items || []).length > 3 && <span className="order-more">+{order.items.length - 3} more</span>}</div>
                      <div className="my-order-footer">
                        <span className="order-total"><small>Order total</small><strong>{formatPrice(order.total_amount)}</strong></span>
                        <div className="order-footer-actions">
                          {['pending', 'confirmed', 'shipped', 'out_for_delivery'].includes(
  (order.order_status || '').toLowerCase()
) && <button type="button" className="order-cancel-action" onClick={() => openOrderAction(order,'cancel')}>Cancel this order</button>}
                          {order.order_status === 'delivered' && (order.items || []).some(item => getActionableQuantity(order, item, 'return') > 0) && <button type="button" className="order-return-action" onClick={() => openOrderAction(order,'return')}><RotateCcw size={14}/> Request return</button>}
                          <button type="button" className="order-details-action" aria-expanded={expandedOrder === order.id} onClick={() => setExpandedOrder(expandedOrder === order.id ? null : order.id)}>{expandedOrder === order.id ? 'Hide details' : 'Order details'} <ChevronDown size={15}/></button>
                        </div>
                      </div>
                      {expandedOrder === order.id && <div className="order-detail-panel"><div><h4><MapPin size={15}/> Delivery address</h4><p><strong>{order.delivery_name}</strong><br/>{order.delivery_address}<br/>{order.delivery_city}, {order.delivery_state} {order.delivery_pincode}<br/>{order.delivery_phone}</p></div><div><h4><CreditCard size={15}/> Payment summary</h4><p>Subtotal <span>{formatPrice(order.subtotal)}</span><br/>Shipping <span>{formatPrice(order.shipping_charge)}</span>{Number(order.discount_amount) > 0 && <><br/>Discount <span>−{formatPrice(order.discount_amount)}</span></>}<br/><strong>Total <span>{formatPrice(order.total_amount)}</span></strong></p></div>{refunds.filter(entry => Number(entry.order) === Number(order.id)).map(refund => <div className="order-refund-note" key={refund.id}><Wallet size={15}/><span>Refund <strong>{refund.status}</strong><small>{formatPrice(refund.amount)} · {refund.refund_reference?.startsWith('WALLET-') ? 'Added to your Loura wallet' : refund.refund_reference || 'Waiting for refund processing'}</small></span></div>)}</div>}

                    </article>
                  ))}
                </div>
              )}
              {!loading && !error && orders.length > 0 && !orders.some(matchesOrder) && <div className="orders-no-results"><Search size={22}/><strong>No matching orders</strong><span>Try a different search or filter.</span></div>}
            </section>
          ) : section === 'coupons' ? (
            <section className="account-coupons-section">
              {couponsLoading ? <div className="orders-message"><RefreshCw size={22} className="orders-spin"/><p>Loading your coupons…</p></div> : couponsError ? <div className="orders-message orders-error"><p>{couponsError}</p><button type="button" onClick={() => setOrdersReloadKey(value => value + 1)}>Try again</button></div> : coupons.length ? <>
                <div className="account-coupons-heading"><div><span>YOUR LOURA OFFERS</span><h2>Ready when you are.</h2><p>Copy a code and enter it at checkout to use your offer.</p></div><TicketPercent size={32}/></div>
                <div className="account-coupon-list">{coupons.map(coupon => <article className="account-coupon-card" key={coupon.id}>
                  <div className="account-coupon-main"><span className="account-coupon-kicker">COUPON CODE</span><strong className="account-coupon-code">{coupon.code}</strong><p>{coupon.description || 'A special offer from Loura.'}</p></div>
                  <div className="account-coupon-value"><strong>{coupon.discount_type === 'percentage' ? `${Number(coupon.discount_value)}% off` : `${formatPrice(coupon.discount_value)} off`}</strong>{coupon.maximum_discount && <small>Up to {formatPrice(coupon.maximum_discount)}</small>}</div>
                  <div className="account-coupon-rules"><span>Minimum order <strong>{formatPrice(coupon.minimum_order_amount)}</strong></span><span>Valid until <strong>{formatDate(coupon.expiry_date)}</strong></span></div>
                  <button type="button" onClick={() => copyCoupon(coupon.code)}>{copiedCoupon === coupon.code ? <Check size={14}/> : <Copy size={14}/>} {copiedCoupon === coupon.code ? 'Copied' : 'Copy code'}</button>
                </article>)}</div>
              </> : <div className="account-section-empty"><TicketPercent size={36} strokeWidth={1.5}/><h2>No coupons available</h2><p>Active coupons you can use at checkout will appear here.</p><button className="orders-shop-button" onClick={() => navigate('/shop')}>Explore Jewellery</button></div>}
            </section>
          ) : section === 'wallet' ? (
            <section className="account-wallet-section">
              {loading ? <div className="orders-message"><RefreshCw size={22} className="orders-spin"/><p>Loading your wallet…</p></div> : error ? <div className="orders-message orders-error"><p>{error}</p><button type="button" onClick={() => setOrdersReloadKey(value => value + 1)}>Try again</button></div> : <>
                <div className="account-wallet-balance"><span><Wallet size={20}/> LOURA WALLET</span><strong>{formatPrice(walletData.balance)}</strong><small>Return refunds approved by our team are added here.</small></div>
                <div className="account-wallet-history"><h2>Wallet activity</h2>{walletData.transactions.length ? walletData.transactions.map(entry => <article key={entry.id}><span className="wallet-transaction-icon"><Wallet size={16}/></span><div><strong>{entry.description}</strong><small>{formatDate(entry.created_at)}{entry.order_number ? ` · Order #${String(entry.order_number).slice(0, 8).toUpperCase()}` : ''}</small></div><b className={entry.type}>{entry.type === 'credit' ? '+' : '−'}{formatPrice(entry.amount)}</b></article>) : <p className="account-wallet-empty">No wallet activity yet. Approved return refunds will appear here.</p>}</div>
              </>}
            </section>
          ) : (
            <section className="account-section-empty">
              <Icon size={36} strokeWidth={1.5} aria-hidden="true" />
              <h2>{page.empty}</h2>

              {section === 'coupons' && (
                <p>Check back later for Loura offers.</p>
              )}

              {section === 'wallet' && (
                <p>Wallet features will be available here.</p>
              )}
            </section>
          )}
        </div>
      </main>

      {orderAction && <div className="customer-order-action-overlay" onClick={() => !actionBusy && setOrderAction(null)}>
        <form className="customer-order-action-modal" onSubmit={submitOrderAction} onClick={event => event.stopPropagation()}>
          <button type="button" className="customer-order-action-close" aria-label="Close" onClick={() => setOrderAction(null)}>×</button>
          <span>{orderAction.action === 'cancel' ? 'ORDER CANCELLATION' : 'RETURN REQUEST'}</span>
          <h2>{orderAction.action === 'cancel' ? 'Cancel this order?' : 'Request a return'}</h2>
          <p>{orderAction.action === 'cancel' ? 'Choose one product to cancel, or cancel the entire order.' : 'Choose the product and quantity you want to return. We’ll review your request before approving it.'}</p>
          {orderAction.action === 'cancel' && <label className="order-whole-action"><input type="checkbox" checked={cancelEntireOrder} onChange={event => setCancelEntireOrder(event.target.checked)} /> Cancel the entire order</label>}
          {!cancelEntireOrder && <div className="order-action-item-fields">
            <label htmlFor="customer-action-product">Product</label>
            <select id="customer-action-product" value={actionItemId} onChange={event => { setActionItemId(event.target.value); setActionQuantity(1) }} required>
              {(orderAction.order.items || []).filter(item => getActionableQuantity(orderAction.order, item, orderAction.action) > 0).map(item => <option key={item.id} value={item.id}>{item.product_name} · {getActionableQuantity(orderAction.order, item, orderAction.action)} available</option>)}
            </select>
            <label htmlFor="customer-action-quantity">Quantity</label>
            <select id="customer-action-quantity" value={actionQuantity} onChange={event => setActionQuantity(Number(event.target.value))}>
              {Array.from({ length: Math.max(1, getActionableQuantity(orderAction.order, (orderAction.order.items || []).find(item => String(item.id) === actionItemId) || {}, orderAction.action)) }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
            </select>
          </div>}
          {orderAction.action === 'return' && <>
            <p>Tell us why you would like to return this delivered item. Our team will review your request.</p>
            <label htmlFor="customer-order-reason">Reason for return</label>
            <textarea id="customer-order-reason" rows="3" value={actionReason} onChange={event => setActionReason(event.target.value)} placeholder="Describe the issue or reason" />
          </>}
          {actionError && <p className="customer-order-action-error" role="alert">{actionError}</p>}
          <footer>
            <button type="button" onClick={() => setOrderAction(null)} disabled={actionBusy}>Go back</button>
            <button type="submit" disabled={actionBusy || (!cancelEntireOrder && !actionItemId)}>{actionBusy ? 'Submitting…' : orderAction.action === 'cancel' ? cancelEntireOrder ? 'Cancel entire order' : 'Cancel selected item' : 'Submit return request'}</button>
          </footer>
        </form>
      </div>}

      <SiteFooter />
    </div>
  )
}
