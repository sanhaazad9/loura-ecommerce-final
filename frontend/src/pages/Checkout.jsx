import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  MapPin,
  PackageCheck,
  Plus,
  ShieldCheck,
} from 'lucide-react'

import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile from '../hooks/useProfile'
import './Checkout.css'

const API = 'http://127.0.0.1:8000/api'

const emptyAddress = {
  full_name: '',
  phone: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'India',
  is_default: false,
}

async function readResponse(response) {
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(
      data.error ||
      data.detail ||
      data.message ||
      Object.values(data).flat(Infinity).find(
        value => typeof value === 'string'
      ) ||
      'Something went wrong. Please try again.'
    )
  }

  return data
}

function Checkout() {
  const navigate = useNavigate()

  const searchParams = new URLSearchParams(window.location.search)

  const directProductId = searchParams.get('product_id') || ''

  const directQuantity = Math.max(
    1,
    Number(searchParams.get('quantity')) || 1
  )

  const token = localStorage.getItem('token')

  const { profileImage, initial } = useProfile()

  const headers = useMemo(() => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  }), [token])

  const [summary, setSummary] = useState(null)
  const [addresses, setAddresses] = useState([])
  const [selectedAddress, setSelectedAddress] = useState('')

  const [paymentMethod, setPaymentMethod] = useState('cod')

  // WALLET STATE
  const [walletBalance, setWalletBalance] = useState(null)

  const [showAddressForm, setShowAddressForm] = useState(false)
  const [addressForm, setAddressForm] = useState(emptyAddress)

  const [loading, setLoading] = useState(true)
  const [savingAddress, setSavingAddress] = useState(false)
  const [placingOrder, setPlacingOrder] = useState(false)

  const [couponCode, setCouponCode] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState(null)
  const [couponLoading, setCouponLoading] = useState(false)
  const [couponMessage, setCouponMessage] = useState('')
  const [couponError, setCouponError] = useState('')

  const [error, setError] = useState('')
  const [placedOrder, setPlacedOrder] = useState(null)

  const [pendingPaymentOrder, setPendingPaymentOrder] = useState(null)

  // ==============================
  // LOAD CHECKOUT DATA
  // ==============================

  useEffect(() => {
    if (!token) {
      navigate('/login?next=%2Fcheckout', { replace: true })
      return
    }

    let active = true

    Promise.all([
      fetch(
        `${API}/orders/checkout-summary/${
          directProductId
            ? `?product_id=${encodeURIComponent(directProductId)}&quantity=${directQuantity}`
            : ''
        }`,
        {
          headers,
          cache: 'no-store',
        }
      ).then(readResponse),

      fetch(`${API}/accounts/addresses/`, {
        headers,
      }).then(readResponse),

      fetch(`${API}/orders/my-wallet/`, {
        headers,
        cache: 'no-store',
      }).then(readResponse),
    ])
      .then(([cartData, addressData, walletData]) => {
        if (!active) return

        setSummary(cartData)

        const list = Array.isArray(addressData)
          ? addressData
          : addressData.results || []

        setAddresses(list)

        setSelectedAddress(
          String(
            list.find(address => address.is_default)?.id ||
            list[0]?.id ||
            ''
          )
        )

        setWalletBalance(Number(walletData.balance || 0))

        if (!list.length) {
          setShowAddressForm(true)
        }
      })
      .catch(err => {
        if (active) {
          setError(err.message)
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [
    headers,
    navigate,
    token,
    directProductId,
    directQuantity,
  ])

  // ==============================
  // HELPERS
  // ==============================

  const formatPrice = value => {
    return `₹${Number(value || 0).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
    })}`
  }

  function getImageUrl(image) {
    if (!image) return ''

    if (
      image.startsWith('http') ||
      image.startsWith('data:')
    ) {
      return image
    }

    return `http://127.0.0.1:8000${
      image.startsWith('/') ? image : `/${image}`
    }`
  }

  // ==============================
  // APPLY COUPON
  // ==============================

  async function applyCoupon(event) {
    event.preventDefault()

    const code = couponCode.trim().toUpperCase()

    if (!code) {
      setCouponError('Enter a coupon code first.')
      setCouponMessage('')
      return
    }

    setCouponLoading(true)
    setCouponError('')
    setCouponMessage('')

    try {
      const result = await fetch(`${API}/coupons/validate/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          code,
          ...(directProductId
            ? {
                product_id: Number(directProductId),
                quantity: directQuantity,
              }
            : {}),
        }),
      }).then(readResponse)

      setAppliedCoupon({
        code: result.coupon?.code || code,
        discount: Number(result.discount || 0),
      })

      setCouponCode(result.coupon?.code || code)
      setCouponMessage(result.message || 'Coupon applied.')

    } catch (err) {
      setAppliedCoupon(null)
      setCouponError(
        err.message || 'This coupon could not be applied.'
      )

    } finally {
      setCouponLoading(false)
    }
  }

  function removeCoupon() {
    setAppliedCoupon(null)
    setCouponCode('')
    setCouponMessage('')
    setCouponError('')
  }

  // ==============================
  // SAVE ADDRESS
  // ==============================

  async function saveAddress() {
    const requiredFields = [
      'full_name',
      'phone',
      'address_line1',
      'city',
      'state',
      'postal_code',
      'country',
    ]

    if (
      requiredFields.some(key => !addressForm[key].trim())
    ) {
      setError(
        'Please complete all required delivery address fields.'
      )
      return
    }

    setSavingAddress(true)
    setError('')

    try {
      const address = await fetch(`${API}/accounts/addresses/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...addressForm,
          is_default: addresses.length === 0,
        }),
      }).then(readResponse)

      setAddresses(current => [...current, address])
      setSelectedAddress(String(address.id))

      setAddressForm(emptyAddress)
      setShowAddressForm(false)

    } catch (err) {
      setError(err.message)

    } finally {
      setSavingAddress(false)
    }
  }

  // ==============================
  // LOAD RAZORPAY
  // ==============================

  async function loadRazorpay() {
    if (window.Razorpay) return

    await new Promise((resolve, reject) => {
      const script = document.createElement('script')

      script.src =
        'https://checkout.razorpay.com/v1/checkout.js'

      script.onload = resolve

      script.onerror = () => {
        reject(
          new Error(
            'Online payment could not be loaded. Please try again.'
          )
        )
      }

      document.body.appendChild(script)
    })
  }

  // ==============================
  // START / RETRY RAZORPAY PAYMENT
  // ==============================

  async function startRazorpayPayment(order) {
    await loadRazorpay()

    const payment = await fetch(
      `${API}/orders/create-razorpay-order/${order.id}/`,
      {
        method: 'POST',
        headers,
      }
    ).then(readResponse)

    const checkout = new window.Razorpay({
      key: payment.razorpay_key,
      amount: payment.amount,
      currency: payment.currency,

      name: 'LOURA',

      description: `Order ${order.order_number}`,

      order_id: payment.razorpay_order_id,

      prefill: {
        name: order.delivery_name || '',
        contact: order.delivery_phone || '',
      },

      theme: {
        color: '#9b8052',
      },

      handler: async result => {
        try {
          const verified = await fetch(
            `${API}/orders/verify-razorpay-payment/${order.id}/`,
            {
              method: 'POST',
              headers,

              body: JSON.stringify({
                razorpay_order_id: result.razorpay_order_id,
                razorpay_payment_id: result.razorpay_payment_id,
                razorpay_signature: result.razorpay_signature,
              }),
            }
          ).then(readResponse)

          const verifiedOrder = verified.order || {}

          setPlacedOrder({
            ...order,
            ...verifiedOrder,

            payment_method:
              verifiedOrder.payment_method || 'razorpay',

            payment_status:
              verifiedOrder.payment_status ||
              verified.payment_status ||
              'paid',

            razorpay_payment_id:
              verifiedOrder.razorpay_payment_id ||
              result.razorpay_payment_id,
          })

          setPendingPaymentOrder(null)
          setError('')

        } catch (err) {
          setError(
            `${err.message} Your order is saved. Please check your order status before retrying payment.`
          )

        } finally {
          setPlacingOrder(false)
        }
      },

      modal: {
        ondismiss: () => {
          setPlacingOrder(false)
        },
      },
    })

    checkout.on('payment.failed', event => {
      setError(
        event.error?.description ||
        'Payment did not go through. You can retry the online payment.'
      )

      setPlacingOrder(false)
    })

    checkout.open()
  }

  // ==============================
  // PLACE ORDER
  // ==============================

  async function submitOrder(event) {
    event.preventDefault()

    if (!selectedAddress) {
      setError(
        'Choose or add a delivery address to continue.'
      )
      return
    }

    setPlacingOrder(true)
    setError('')

    try {
      if (pendingPaymentOrder && paymentMethod !== 'razorpay') {
        throw new Error(
          'Please complete or retry your existing online payment first.'
        )
      }

      // ==============================
      // COD ORDER
      // ==============================

      if (paymentMethod === 'cod') {
        const order = await fetch(
          `${API}/orders/place-order/`,
          {
            method: 'POST',

            headers: {
              ...headers,
              'Idempotency-Key': crypto.randomUUID(),
            },

            body: JSON.stringify({
              address_id: Number(selectedAddress),
              payment_method: 'cod',
              coupon_code: appliedCoupon?.code || '',

              ...(directProductId
                ? {
                    product_id: Number(directProductId),
                    quantity: directQuantity,
                  }
                : {}),
            }),
          }
        ).then(readResponse)

        setPlacedOrder(order.order || order)
        return
      }

      // ==============================
      // WALLET ORDER
      // ==============================

      if (paymentMethod === 'wallet') {
        if (walletBalance === null) {
          throw new Error(
            'Unable to load wallet balance. Please refresh and try again.'
          )
        }

        const checkoutTotal =
          Number(summary.total_amount) -
          Number(appliedCoupon?.discount || 0)

        if (walletBalance < checkoutTotal) {
          throw new Error(
            'Insufficient wallet balance. Please choose another payment method.'
          )
        }

        const order = await fetch(
          `${API}/orders/place-order/`,
          {
            method: 'POST',

            headers: {
              ...headers,
              'Idempotency-Key': crypto.randomUUID(),
            },

            body: JSON.stringify({
              address_id: Number(selectedAddress),
              payment_method: 'wallet',
              coupon_code: appliedCoupon?.code || '',

              ...(directProductId
                ? {
                    product_id: Number(directProductId),
                    quantity: directQuantity,
                  }
                : {}),
            }),
          }
        ).then(readResponse)

        const createdOrder = order.order || order

        setPlacedOrder(createdOrder)

        // Update displayed balance after successful payment.
        setWalletBalance(
          current => Math.max(
            0,
            Number(current || 0) - checkoutTotal
          )
        )

        return
      }

      // ==============================
      // RAZORPAY ORDER
      // ==============================

      let order = pendingPaymentOrder

      if (!order) {
        order = await fetch(
          `${API}/orders/place-order/`,
          {
            method: 'POST',

            headers: {
              ...headers,
              'Idempotency-Key': crypto.randomUUID(),
            },

            body: JSON.stringify({
              address_id: Number(selectedAddress),
              payment_method: 'razorpay',
              coupon_code: appliedCoupon?.code || '',

              ...(directProductId
                ? {
                    product_id: Number(directProductId),
                    quantity: directQuantity,
                  }
                : {}),
            }),
          }
        ).then(readResponse)

        order = order.order || order

        setPendingPaymentOrder(order)
      }

      await startRazorpayPayment(order)

    } catch (err) {
      setError(err.message)
      setPlacingOrder(false)
    }
  }

  // ==============================
  // CONFIRMATION DATA
  // ==============================

  const selectedAddressDetails = addresses.find(
    address => String(address.id) === selectedAddress
  ) || {}

  const confirmationItems =
    Array.isArray(placedOrder?.items) &&
    placedOrder.items.length > 0
      ? placedOrder.items
      : Array.isArray(placedOrder?.order_items) &&
          placedOrder.order_items.length > 0
        ? placedOrder.order_items
        : summary?.items || []

  const rawDeliveryAddress =
    placedOrder?.delivery_address ||
    placedOrder?.shipping_address

  const confirmationAddress =
    placedOrder?.address_snapshot ||
    placedOrder?.delivery_address_snapshot ||
    (
      typeof rawDeliveryAddress === 'object'
        ? rawDeliveryAddress
        : null
    ) ||
    placedOrder?.address ||
    selectedAddressDetails

  const addressLine1 =
    typeof rawDeliveryAddress === 'string'
      ? rawDeliveryAddress
      : placedOrder?.delivery_address_line1 ||
        confirmationAddress?.address_line1

  const addressLines = [
    placedOrder?.delivery_name ||
      confirmationAddress?.full_name ||
      confirmationAddress?.name,

    placedOrder?.delivery_phone ||
      confirmationAddress?.phone,

    addressLine1,

    placedOrder?.delivery_address_line2 ||
      confirmationAddress?.address_line2,

    [
      placedOrder?.delivery_city || confirmationAddress?.city,
      placedOrder?.delivery_state || confirmationAddress?.state,
      placedOrder?.delivery_postal_code ||
        confirmationAddress?.postal_code ||
        confirmationAddress?.pincode,
    ].filter(Boolean).join(', '),

    confirmationAddress?.country,
  ]
    .filter(Boolean)
    .filter((line, index, array) =>
      array.findIndex(
        item =>
          String(item).trim().toLowerCase() ===
          String(line).trim().toLowerCase()
      ) === index
    )

  const orderDate =
    placedOrder?.order_date ||
    placedOrder?.created_at

  const parsedOrderDate = orderDate
    ? new Date(orderDate)
    : null

  const formattedOrderDate =
    parsedOrderDate &&
    !Number.isNaN(parsedOrderDate.getTime())
      ? parsedOrderDate.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '—'

  const finalPaymentMethod = String(
    placedOrder?.payment_method || paymentMethod
  ).toLowerCase()

  const isCOD =
    finalPaymentMethod === 'cod' ||
    finalPaymentMethod === 'cash_on_delivery'

  const isWallet = finalPaymentMethod === 'wallet'

  const normalizedPaymentStatus = String(
    placedOrder?.payment_status || 'pending'
  ).toLowerCase()

  const paymentIsSuccessful = [
    'paid',
    'captured',
    'success',
    'successful',
  ].includes(normalizedPaymentStatus)

  const paymentStatusLabel = isCOD
    ? 'Pay on Delivery'
    : isWallet
      ? 'Paid using Wallet'
      : paymentIsSuccessful
        ? 'Payment Successful'
        : normalizedPaymentStatus === 'failed'
          ? 'Payment Failed'
          : normalizedPaymentStatus === 'refunded'
            ? 'Refunded'
            : 'Payment Pending'

  const paymentStatusClass = isCOD
    ? 'pending'
    : paymentIsSuccessful || isWallet
      ? 'paid'
      : normalizedPaymentStatus

  const paymentId =
    placedOrder?.razorpay_payment_id ||
    placedOrder?.payment_id

  const orderNumber =
    placedOrder?.order_number ||
    placedOrder?.id

  const orderTotal = Number(
    placedOrder?.total_amount ??
    placedOrder?.total ??
    placedOrder?.grand_total ??
    summary?.total_amount ??
    0
  )

  const orderSubtotal = Number(
    placedOrder?.subtotal ??
    placedOrder?.sub_total ??
    summary?.subtotal ??
    orderTotal
  )

  const deliveryCharge = Number(
    placedOrder?.shipping_charge ??
    placedOrder?.shipping_cost ??
    summary?.shipping_charge ??
    0
  )

  // ==============================
  // LOADING
  // ==============================

  if (loading) {
    return (
      <div className="checkout-page">

        <Navbar
          isLoggedIn={Boolean(token)}
          profileImage={profileImage}
          initial={initial}
        />

        <div className="checkout-state">
          Loading checkout…
        </div>

        <SiteFooter />

      </div>
    )
  }

  // ==============================
  // ORDER CONFIRMATION
  // ==============================

  if (placedOrder) {
    return (
      <div className="checkout-page checkout-confirmation-page">

        <Navbar
          isLoggedIn
          profileImage={profileImage}
          initial={initial}
        />

        <main className="loura-confirmation">

          <section className="loura-confirmation-head">

            <div className="loura-confirmation-icon">
              <Check size={27} strokeWidth={1.6} />
            </div>

            <span className="loura-confirmation-label">
              {isCOD ? 'ORDER PLACED' : 'ORDER CONFIRMED'}
            </span>

            <h1>Your order is confirmed</h1>

            <p>
              Thank you for choosing Loura.
              We'll keep you updated on your order.
            </p>

            <Link
              to="/home"
              className="loura-continue-btn"
            >
              Continue Shopping <span>→</span>
            </Link>

          </section>

          <section className="loura-order-card">

            <div className="loura-order-meta">

              <div>
                <span>Order Number</span>
                <strong>#{orderNumber}</strong>
              </div>

              <div>
                <span>Order Date</span>
                <strong>{formattedOrderDate}</strong>
              </div>

              <div>
                <span>Payment Method</span>

                <strong>
                  {isCOD
                    ? 'Cash on Delivery'
                    : isWallet
                      ? 'Loura Wallet'
                      : 'Razorpay'}
                </strong>

                <small
                  className={`loura-payment-badge ${paymentStatusClass}`}
                >
                  {paymentStatusLabel}
                </small>
              </div>

            </div>

            {paymentId && (
              <div className="loura-payment-id">
                Payment ID: <strong>{paymentId}</strong>
              </div>
            )}

            <div className="loura-order-products">

              <h2>Order Items</h2>

              {confirmationItems.length > 0 ? (
                confirmationItems.map((item, index) => {
                  const itemImage =
                    item.product_image ||
                    item.image ||
                    item.product?.image

                  const itemPrice = Number(
                    item.subtotal ??
                    item.total_price ??
                    item.price ??
                    0
                  )

                  return (
                    <div
                      className="loura-order-product"
                      key={item.id || item.product || index}
                    >

                      <div className="loura-order-product-image">

                        {itemImage ? (
                          <img
                            src={getImageUrl(itemImage)}
                            alt={
                              item.product_name ||
                              item.name ||
                              'Loura jewellery'
                            }
                          />
                        ) : (
                          <PackageCheck size={25} />
                        )}

                      </div>

                      <div className="loura-order-product-info">

                        <strong>
                          {item.product_name ||
                            item.name ||
                            item.product?.name ||
                            'Loura Jewellery'}
                        </strong>

                        <span>
                          Quantity: {item.quantity || 1}
                        </span>

                      </div>

                      <strong className="loura-order-product-price">
                        {formatPrice(itemPrice)}
                      </strong>

                    </div>
                  )
                })
              ) : (
                <p className="confirmation-empty">
                  Your order items are confirmed.
                </p>
              )}

            </div>

            <div className="loura-order-bottom">

              <div className="loura-delivery-address">

                <h2>
                  <MapPin size={19} />
                  Delivery Address
                </h2>

                {addressLines.length > 0 ? (
                  addressLines.map((line, index) => (
                    <p key={index}>{line}</p>
                  ))
                ) : (
                  <p>
                    Your delivery address is saved with your order.
                  </p>
                )}

              </div>

              <div className="loura-order-total">

                <h2>Order Summary</h2>

                <div>
                  <span>Subtotal</span>
                  <strong>{formatPrice(orderSubtotal)}</strong>
                </div>

                <div>
                  <span>Delivery</span>

                  <strong>
                    {deliveryCharge === 0
                      ? 'Free'
                      : formatPrice(deliveryCharge)}
                  </strong>
                </div>

                <div className="loura-final-total">
                  <span>Total</span>
                  <strong>{formatPrice(orderTotal)}</strong>
                </div>

              </div>

            </div>

            <div className="loura-order-footer">
              <span>♥</span>
              Thank you for shopping with Loura.
            </div>

          </section>

        </main>

        <SiteFooter />

      </div>
    )
  }

  // ==============================
  // EMPTY CART
  // ==============================

  if (!summary || !summary.items?.length) {
    return (
      <div className="checkout-page">

        <Navbar
          isLoggedIn={Boolean(token)}
          profileImage={profileImage}
          initial={initial}
        />

        <div className="checkout-state">

          <PackageCheck size={36} />

          <h1>
            {error
              ? 'Checkout is unavailable'
              : 'Your bag is empty'}
          </h1>

          <p>
            {error || 'Add something lovely before checking out.'}
          </p>

          <Link
            className="checkout-primary"
            to={
              directProductId
                ? `/product/${directProductId}`
                : '/shop'
            }
          >
            {directProductId
              ? 'Back to product'
              : 'Explore the collection'}
          </Link>

        </div>

        <SiteFooter />

      </div>
    )
  }

  // ==============================
  // NORMAL CHECKOUT PAGE
  // ==============================

  return (
    <div className="checkout-page">

      <Navbar
        isLoggedIn={Boolean(token)}
        profileImage={profileImage}
        initial={initial}
      />

      <header className="checkout-header">

        <span className="checkout-eyebrow">
          A FEW DETAILS
        </span>

        <h1>Checkout</h1>

        <div className="checkout-steps">

          <span className="checkout-step-done">
            <Check size={13} /> Bag
          </span>

          <i />

          <span className="checkout-step-current">
            Delivery & payment
          </span>

          <i />

          <span>Confirmation</span>

        </div>

      </header>

      <main className="checkout-layout">

        <form
          className="checkout-form"
          onSubmit={submitOrder}
        >

          {error && (
            <div className="checkout-error" role="alert">
              {error}
            </div>
          )}

          {/* DELIVERY ADDRESS */}

          <section className="checkout-section">

            <div className="checkout-section-heading">

              <span className="checkout-number">
                01
              </span>

              <div>
                <h2>Delivery address</h2>
                <p>Where should we send your order?</p>
              </div>

            </div>

            {addresses.length > 0 && (
              <div className="checkout-address-list">

                {addresses.map(address => (
                  <label
                    className={`checkout-address-card${
                      String(address.id) === selectedAddress
                        ? ' selected'
                        : ''
                    }`}
                    key={address.id}
                  >

                    <input
                      type="radio"
                      name="delivery-address"
                      value={address.id}
                      checked={
                        String(address.id) === selectedAddress
                      }
                      onChange={() =>
                        setSelectedAddress(String(address.id))
                      }
                    />

                    <MapPin size={18} />

                    <span>

                      <strong>
                        {address.full_name}
                      </strong>

                      <small>
                        {[
                          address.address_line1,
                          address.address_line2,
                          address.city,
                          address.state,
                          address.postal_code,
                          address.country,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </small>

                      <small>{address.phone}</small>

                    </span>

                    {address.is_default && (
                      <em>DEFAULT</em>
                    )}

                  </label>
                ))}

              </div>
            )}

            {!showAddressForm && (
              <button
                className="checkout-add-address"
                type="button"
                onClick={() => setShowAddressForm(true)}
              >
                <Plus size={16} />
                Add a new address
              </button>
            )}

            {showAddressForm && (
              <div className="checkout-new-address">

                <div className="checkout-new-address-heading">

                  <h3>New delivery address</h3>

                  {addresses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAddressForm(false)}
                    >
                      Cancel
                    </button>
                  )}

                </div>

                <div className="checkout-fields">

                  {[
                    ['full_name', 'Full name'],
                    ['phone', 'Phone number'],
                    ['address_line1', 'Address line'],
                    ['address_line2', 'Apartment, suite (optional)'],
                    ['city', 'City'],
                    ['state', 'State'],
                    ['postal_code', 'Postal code'],
                    ['country', 'Country'],
                  ].map(([key, label]) => (
                    <label
                      className={
                        key === 'address_line1' ||
                        key === 'address_line2'
                          ? 'checkout-field-wide'
                          : ''
                      }
                      key={key}
                    >

                      {label}

                      <input
                        required={key !== 'address_line2'}
                        autoComplete={
                          key === 'postal_code'
                            ? 'postal-code'
                            : key === 'full_name'
                              ? 'name'
                              : 'off'
                        }
                        value={addressForm[key]}
                        onChange={event =>
                          setAddressForm({
                            ...addressForm,
                            [key]: event.target.value,
                          })
                        }
                      />

                    </label>
                  ))}

                </div>

                <button
                  className="checkout-add-address-save"
                  type="button"
                  onClick={saveAddress}
                  disabled={savingAddress}
                >
                  {savingAddress
                    ? 'Saving…'
                    : 'Save this address'}
                </button>

              </div>
            )}

          </section>

          {/* PAYMENT METHOD */}

          <section className="checkout-section">

            <div className="checkout-section-heading">

              <span className="checkout-number">
                02
              </span>

              <div>
                <h2>Payment method</h2>
                <p>Choose how you’d like to pay.</p>
              </div>

            </div>

            <div className="checkout-payment-options">

              {/* COD */}

              <label
                className={`checkout-payment-card${
                  paymentMethod === 'cod' ? ' selected' : ''
                }`}
              >

                <input
                  type="radio"
                  name="payment"
                  value="cod"
                  checked={paymentMethod === 'cod'}
                  disabled={Boolean(pendingPaymentOrder)}
                  onChange={() => setPaymentMethod('cod')}
                />

                <span className="checkout-payment-icon">
                  ₹
                </span>

                <span>
                  <strong>Cash on delivery</strong>
                  <small>Pay when your order arrives</small>
                </span>

              </label>

              {/* RAZORPAY */}

              <label
                className={`checkout-payment-card${
                  paymentMethod === 'razorpay' ? ' selected' : ''
                }`}
              >

                <input
                  type="radio"
                  name="payment"
                  value="razorpay"
                  checked={paymentMethod === 'razorpay'}
                  onChange={() => setPaymentMethod('razorpay')}
                />

                <span className="checkout-payment-icon checkout-payment-online">
                  ▤
                </span>

                <span>
                  <strong>Pay online</strong>
                  <small>UPI, cards, net banking & more</small>
                </span>

              </label>

              {/* WALLET */}

              <label
                className={`checkout-payment-card${
                  paymentMethod === 'wallet' ? ' selected' : ''
                }`}
              >

                <input
                  type="radio"
                  name="payment"
                  value="wallet"
                  checked={paymentMethod === 'wallet'}
                  disabled={Boolean(pendingPaymentOrder)}
                  onChange={() => setPaymentMethod('wallet')}
                />

                <span className="checkout-payment-icon">
                  ◈
                </span>

                <span>
                  <strong>Loura Wallet</strong>

                  <small>
                    {walletBalance === null
                      ? 'Balance unavailable'
                      : `Available balance: ${formatPrice(walletBalance)}`}
                  </small>
                </span>

              </label>

            </div>

            {paymentMethod === 'wallet' &&
              walletBalance !== null &&
              summary && (
                <div className="checkout-wallet-info">

                  <p>
                    Wallet balance: <strong>{formatPrice(walletBalance)}</strong>
                  </p>

                  <p>
                    Order total: <strong>
                      {formatPrice(
                        Number(summary.total_amount) -
                        Number(appliedCoupon?.discount || 0)
                      )}
                    </strong>
                  </p>

                  {walletBalance <
                    Number(summary.total_amount) -
                    Number(appliedCoupon?.discount || 0) && (
                    <p className="checkout-wallet-insufficient">
                      Insufficient wallet balance. Please choose another payment method.
                    </p>
                  )}

                </div>
              )}

          </section>

          {/* PLACE ORDER */}

          <button
            className="checkout-place-order"
            type="submit"
            disabled={
              placingOrder ||
              !selectedAddress ||
              (paymentMethod === 'wallet' && walletBalance === null)
            }
          >
            {placingOrder
              ? 'Preparing your order…'
              : pendingPaymentOrder
                ? 'Retry secure payment'
                : paymentMethod === 'razorpay'
                  ? 'Continue to secure payment'
                  : 'Place order'}
          </button>

          <p className="checkout-trust">
            <ShieldCheck size={15} />
            Your information is protected and used only to complete your order.
          </p>

        </form>

        {/* ORDER SUMMARY */}

        <aside className="checkout-summary">

          <div className="checkout-summary-top">
            <h2>Order summary</h2>
            <Link to="/cart">Edit bag</Link>
          </div>

          <div className="checkout-summary-items">

            {summary.items.map(item => (
              <div
                className="checkout-summary-item"
                key={item.id}
              >

                <div className="checkout-item-image">

                  {item.image ? (
                    <img
                      src={getImageUrl(item.image)}
                      alt=""
                    />
                  ) : (
                    <PackageCheck size={20} />
                  )}

                </div>

                <div className="checkout-item-info">

                  <strong>
                    {item.product_name}
                  </strong>

                  <small>
                    Qty {item.quantity}
                  </small>

                </div>

                <strong>
                  {formatPrice(item.subtotal)}
                </strong>

              </div>
            ))}

          </div>

          {/* COUPON */}

          <form
            className="checkout-coupon"
            onSubmit={applyCoupon}
          >

            <label htmlFor="checkout-coupon-code">
              Coupon code
            </label>

            <div className="checkout-coupon-controls">

              <input
                id="checkout-coupon-code"
                value={couponCode}
                onChange={event =>
                  setCouponCode(event.target.value.toUpperCase())
                }
                placeholder="Enter code"
                disabled={
                  couponLoading || Boolean(appliedCoupon)
                }
              />

              <button
                type="submit"
                disabled={
                  couponLoading || Boolean(appliedCoupon)
                }
              >
                {couponLoading ? 'Checking…' : 'Apply'}
              </button>

            </div>

            {couponError && (
              <p
                className="checkout-coupon-feedback error"
                role="alert"
              >
                {couponError}
              </p>
            )}

            {couponMessage && (
              <p
                className="checkout-coupon-feedback success"
                role="status"
              >
                {couponMessage}

                {appliedCoupon && (
                  <button
                    type="button"
                    onClick={removeCoupon}
                  >
                    Remove
                  </button>
                )}

              </p>
            )}

          </form>

          {/* PRICE DETAILS */}

          <div className="checkout-price-row">
            <span>Subtotal</span>
            <span>{formatPrice(summary.subtotal)}</span>
          </div>

          <div className="checkout-price-row">
            <span>Delivery</span>

            <span>
              {Number(summary.shipping_charge) === 0
                ? 'Complimentary'
                : formatPrice(summary.shipping_charge)}
            </span>
          </div>

          {appliedCoupon && (
            <div className="checkout-price-row checkout-discount-row">

              <span>
                Coupon ({appliedCoupon.code})
              </span>

              <span>
                −{formatPrice(appliedCoupon.discount)}
              </span>

            </div>
          )}

          <div className="checkout-free-delivery">

            {Number(summary.free_shipping_minimum) > 0
              ? Number(summary.shipping_charge) === 0
                ? 'Free delivery applied to this order.'
                : `Add ${formatPrice(
                    Math.max(
                      0,
                      Number(summary.free_shipping_minimum) -
                      Number(summary.subtotal)
                    )
                  )} more for free delivery on orders of ${formatPrice(
                    summary.free_shipping_minimum
                  )} or more.`
              : 'Standard delivery charges apply to this order.'}

          </div>

          <div className="checkout-total">

            <span>Total</span>

            <strong>
              {formatPrice(
                Number(summary.total_amount) -
                Number(appliedCoupon?.discount || 0)
              )}
            </strong>

          </div>

          <p className="checkout-summary-note">
            Taxes included where applicable.
          </p>

        </aside>

      </main>

      <div className="checkout-back">
        <Link to="/cart">
          <ArrowLeft size={15} />
          Return to bag
        </Link>
      </div>

      <SiteFooter />

    </div>
  )
}

export default Checkout