import { useEffect, useState } from 'react'
import {
  Search,
  Eye,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
  Package,
  ShoppingBag,
} from 'lucide-react'

import AdminShell from './AdminShell'
import AdminConfirmDialog from './AdminConfirmDialog'
import { adminApi, imageUrl } from './adminApi'
import './AdminOrders.css'

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
]

const PAYMENT_STATUSES = [
  'pending',
  'paid',
  'failed',
  'refunded',
  'partially_refunded',
]

const formatStatus = (status = '') =>
  status.replaceAll('_', ' ').replace(/\b\w/g, (char) => char.toUpperCase())

const DELIVERY_STATUS_LABELS = {
  pending: 'Placed',
  confirmed: 'Placed',
  shipped: 'Placed',
  out_for_delivery: 'Placed',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

const formatDeliveryStatus = (status = '') =>
  DELIVERY_STATUS_LABELS[status] || formatStatus(status)

const formatDeliveryFilterStatus = status => ({
  pending: 'Placed · Pending',
  confirmed: 'Placed · Confirmed',
  shipped: 'Placed · Shipped',
  out_for_delivery: 'Placed · Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}[status] || formatStatus(status))

const formatPaymentMethod = (method = '') => ({
  cod: 'Cash on delivery',
  razorpay: 'Razorpay',
}[String(method).toLowerCase()] || formatStatus(method))

const formatCurrency = (amount) =>
  `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

const formatDate = (date) =>
  date
    ? new Date(date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '-'

const getRemainingQuantity = (item) => {
  if (item.remaining_quantity !== undefined && item.remaining_quantity !== null) {
    return Math.max(0, Number(item.remaining_quantity))
  }

  return Math.max(
    0,
    Number(item.quantity || 0) -
      Number(item.cancelled_quantity || 0) -
      Number(item.returned_quantity || 0)
  )
}

export default function AdminOrders() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [paymentFilter, setPaymentFilter] = useState('')
  const [page, setPage] = useState(1)

  const [pagination, setPagination] = useState({
    count: 0,
    next: null,
    previous: null,
  })

  const [selectedOrder, setSelectedOrder] = useState(null)
  const [updating, setUpdating] = useState(false)

  // Stores the order awaiting delivery confirmation.
  const [pendingDeliveryOrder, setPendingDeliveryOrder] = useState(null)

  // Normalize payment details before checking delivery eligibility.
  const paymentStatus = String(selectedOrder?.payment_status || '')
    .toLowerCase()
    .replaceAll(' ', '_')

  const paymentMethod = String(selectedOrder?.payment_method || '')
    .toLowerCase()

  const canMarkDelivered =
    paymentMethod !== 'razorpay' ||
    ['paid', 'partially_refunded'].includes(paymentStatus)

  async function fetchOrders(currentPage = 1) {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams()

      if (search.trim()) {
        params.append('search', search.trim())
      }

      if (statusFilter) {
        params.append('status', statusFilter)
      }

      if (paymentFilter) {
        params.append('payment_status', paymentFilter)
      }

      params.append('page', currentPage)

      const data = await adminApi(
        `/orders/admin/orders/?${params.toString()}`
      )

      setOrders(data.results || [])

      setPagination({
        count: data.count || 0,
        next: data.next,
        previous: data.previous,
      })

      setPage(currentPage)
    } catch (err) {
      setError(err.message || 'Unable to load orders.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOrders(1)
  }, [statusFilter, paymentFilter])

  function handleSearch(event) {
    event.preventDefault()
    fetchOrders(1)
  }

  // Updates the delivery status through the backend.
  async function updateStatus(order, newStatus) {
    if (newStatus === order.order_status) return false

    setUpdating(true)
    setError('')

    try {
      await adminApi(`/orders/admin/orders/${order.id}/status/`, {
        method: 'PATCH',
        body: JSON.stringify({
          order_status: newStatus,
        }),
      })

      await fetchOrders(page)

      if (selectedOrder?.id === order.id) {
        setSelectedOrder({
          ...selectedOrder,
          order_status: newStatus,
        })
      }

      return true
    } catch (err) {
      setError(err.message || 'Unable to update delivery status.')
      return false
    } finally {
      setUpdating(false)
    }
  }

  // Runs only after the admin confirms delivery.
  async function confirmDelivery() {
    if (!pendingDeliveryOrder || updating) return

    const success = await updateStatus(
      pendingDeliveryOrder,
      'delivered'
    )

    if (success) {
      setPendingDeliveryOrder(null)
    }
  }

  function openOrder(order) {
    setSelectedOrder(order)
  }

  const totalPages = Math.max(
    1,
    Math.ceil(pagination.count / 10)
  )

  return (
    <AdminShell activePage="Orders" title="Orders">

      <div className="admin-orders-page">

        {/* HEADER */}
        <div className="orders-heading">
          <div>
            <p className="orders-eyebrow">ORDER MANAGEMENT</p>
            <h1>Orders</h1>
            <p className="orders-subtitle">
              Manage customer orders and track their progress.
            </p>
          </div>

          <button
            className="orders-refresh"
            type="button"
            onClick={() => fetchOrders(page)}
            disabled={loading}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>

        {/* SEARCH + FILTERS */}
        <div className="orders-toolbar">

          <form className="orders-search" onSubmit={handleSearch}>
            <Search size={17} />

            <input
              type="text"
              placeholder="Search order, customer, email or phone..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <button type="submit">Search</button>
          </form>

          <select
            aria-label="Filter by delivery status"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value)
              setPage(1)
            }}
          >
            <option value="">All Delivery Statuses</option>

            {ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {formatDeliveryFilterStatus(status)}
              </option>
            ))}
          </select>

          <select
            value={paymentFilter}
            onChange={(event) => {
              setPaymentFilter(event.target.value)
              setPage(1)
            }}
          >
            <option value="">All Payment Statuses</option>

            {PAYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {formatStatus(status)}
              </option>
            ))}
          </select>

        </div>

        {/* RESULTS COUNT */}
        <div className="orders-result-info">
          <span>Showing {orders.length} orders</span>
          <span>Total orders: {pagination.count}</span>
        </div>

        {/* ERROR */}
        {error && (
          <div className="orders-error">
            {error}
          </div>
        )}

        {/* TABLE */}
        <div className="orders-table-container">

          <table className="orders-table">

            <thead>
              <tr>
                <th>ORDER</th>
                <th>CUSTOMER</th>
                <th>PRODUCTS</th>
                <th>DATE</th>
                <th>AMOUNT</th>
                <th>PAYMENT</th>
                <th>DELIVERY STATUS</th>
                <th>ACTION</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (
                <tr>
                  <td colSpan="8" className="orders-loading">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan="8" className="orders-empty">
                    <ShoppingBag size={35} />
                    <p>No orders found.</p>
                  </td>
                </tr>
              ) : (
                orders.map((order) => {

                  const activeItems = (order.items || []).filter(
                    item => getRemainingQuantity(item) > 0
                  )

                  const activeQuantity = activeItems.reduce(
                    (total, item) =>
                      total + getRemainingQuantity(item),
                    0
                  )

                  return (
                    <tr key={order.id}>

                      <td>
                        <div className="order-id">
                          #{String(order.id).padStart(5, '0')}
                        </div>

                        <small className="order-number">
                          {order.order_number?.slice(0, 8)}
                        </small>
                      </td>

                      <td>
                        <strong className="order-customer">
                          {order.delivery_name}
                        </strong>

                        <small className="order-phone">
                          {order.delivery_phone}
                        </small>
                      </td>

                      <td>
                        <div className="admin-order-products">

                          {activeItems.length > 0 ? (
                            <div className="admin-order-product">

                              <span className="admin-order-product-image">
                                {activeItems[0].product_image && (
                                  <img
                                    src={imageUrl(activeItems[0].product_image)}
                                    alt=""
                                    onError={(event) => {
                                      event.currentTarget.style.display = 'none'
                                    }}
                                  />
                                )}

                                <Package size={15} aria-hidden="true" />
                              </span>

                              <span className="admin-order-product-copy">

                                <strong
                                  title={activeItems
                                    .map(item => item.product_name)
                                    .join(', ')}
                                >
                                  {activeItems
                                    .map(item => item.product_name)
                                    .join(', ')}
                                </strong>

                                <small>
                                  Qty {activeQuantity} · {activeItems.length}{' '}
                                  {activeItems.length === 1 ? 'product' : 'products'}
                                </small>

                              </span>
                            </div>
                          ) : (
                            <span className="admin-order-no-products">
                              No active products
                            </span>
                          )}

                        </div>
                      </td>

                      <td>
                        {formatDate(order.order_date)}
                      </td>

                      <td className="order-amount">
                        {formatCurrency(order.total_amount)}
                      </td>

                      <td className="order-payment-cell">

                        <span
                          className={`order-payment-badge ${order.payment_status}`}
                        >
                          {formatStatus(order.payment_status)}
                        </span>

                        <small className="order-payment-method">
                          {formatPaymentMethod(order.payment_method)}
                        </small>

                      </td>

                      <td>
                        <span
                          className={`order-status-badge ${order.order_status}`}
                        >
                          {formatDeliveryStatus(order.order_status)}
                        </span>
                      </td>

                      <td>
                        <button
                          className="order-view-button"
                          type="button"
                          onClick={() => openOrder(order)}
                          title="View order"
                        >
                          <Eye size={16} />
                        </button>
                      </td>

                    </tr>
                  )
                })
              )}

            </tbody>
          </table>

        </div>

        {/* PAGINATION */}
        {!loading && orders.length > 0 && (
          <div className="orders-pagination">

            <span>
              Page {page} of {totalPages}
            </span>

            <div className="orders-pagination-buttons">

              <button
                type="button"
                disabled={!pagination.previous || loading}
                onClick={() => fetchOrders(page - 1)}
              >
                <ChevronLeft size={16} />
                Previous
              </button>

              <button
                type="button"
                disabled={!pagination.next || loading}
                onClick={() => fetchOrders(page + 1)}
              >
                Next
                <ChevronRight size={16} />
              </button>

            </div>
          </div>
        )}

      </div>

      {/* ORDER DETAILS MODAL */}
      {selectedOrder && (
        <div
          className="order-modal-overlay"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="order-modal"
            onClick={(event) => event.stopPropagation()}
          >

            {/* MODAL HEADER */}
            <div className="order-modal-header">
              <div>
                <p>ORDER DETAILS</p>

                <h2>
                  Order #{String(selectedOrder.id).padStart(5, '0')}
                </h2>
              </div>

              <button
                type="button"
                className="order-modal-close"
                onClick={() => setSelectedOrder(null)}
              >
                <X size={19} />
              </button>
            </div>

            {/* STATUS */}
            <div className="order-modal-status">

              <div>
                <span>Delivery status</span>

                <strong
                  className={`order-status-badge ${selectedOrder.order_status}`}
                >
                  {formatDeliveryStatus(selectedOrder.order_status)}
                </strong>
              </div>

              <div>
                <span>Payment status</span>

                <strong
                  className={`order-payment-badge ${selectedOrder.payment_status}`}
                >
                  {formatStatus(selectedOrder.payment_status)}
                </strong>
              </div>

            </div>

            {/* UPDATE DELIVERY STATUS */}
            <div className="order-status-update">

              <label htmlFor="order-status-select">
                Update Delivery Status
              </label>

              {selectedOrder.order_status === 'cancelled' ? (
                <strong className="order-status-locked">
                  Cancelled
                </strong>
              ) : (
                <select
                  id="order-status-select"
                  aria-label="Update delivery status"
                  value={
                    selectedOrder.order_status === 'delivered'
                      ? 'delivered'
                      : 'placed'
                  }
                  disabled={updating}
                  onChange={(event) => {
                    if (
                      event.target.value === 'delivered' &&
                      canMarkDelivered
                    ) {
                      setPendingDeliveryOrder(selectedOrder)
                    }
                  }}
                >
                  <option value="placed">
                    Order Placed
                  </option>

                  <option
                    value="delivered"
                    disabled={!canMarkDelivered}
                  >
                    Delivered
                  </option>

                </select>
              )}

              <small>
                {selectedOrder.order_status === 'delivered'
                  ? 'This order has been delivered.'
                  : selectedOrder.order_status === 'cancelled'
                    ? 'This order was cancelled.'
                    : !canMarkDelivered
                      ? 'Complete payment before marking this order delivered.'
                      : 'Update to Delivered when the customer receives the order.'}
              </small>

            </div>

            {/* CUSTOMER DETAILS */}
            <div className="order-modal-section">

              <h3>Customer & Delivery</h3>

              <div className="order-details-grid">

                <div>
                  <span>Name</span>
                  <strong>{selectedOrder.delivery_name}</strong>
                </div>

                <div>
                  <span>Phone</span>
                  <strong>{selectedOrder.delivery_phone}</strong>
                </div>

                <div>
                  <span>City</span>
                  <strong>{selectedOrder.delivery_city}</strong>
                </div>

                <div>
                  <span>State</span>
                  <strong>{selectedOrder.delivery_state}</strong>
                </div>

                <div>
                  <span>Pincode</span>
                  <strong>{selectedOrder.delivery_pincode}</strong>
                </div>

              </div>

              <div className="order-delivery-address">
                <span>Delivery address</span>
                <p>{selectedOrder.delivery_address}</p>
              </div>

            </div>

            {/* ORDER ITEMS */}
            <div className="order-modal-section">

              <h3>
                <Package size={17} />
                Order Items
              </h3>

              <div className="order-items-list">

                {(selectedOrder.items || []).map((item) => {

                  const remainingQuantity = getRemainingQuantity(item)
                  const cancelledQuantity = Number(item.cancelled_quantity || 0)
                  const returnedQuantity = Number(item.returned_quantity || 0)

                  return (
                    <div
                      className={`order-item-row ${
                        remainingQuantity === 0 ? 'order-item-inactive' : ''
                      }`}
                      key={item.id}
                    >

                      <div className="order-item-image">
                        {item.product_image ? (
                          <img
                            src={imageUrl(item.product_image)}
                            alt={item.product_name}
                            onError={(event) => {
                              event.currentTarget.style.display = 'none'
                            }}
                          />
                        ) : (
                          <Package size={20} />
                        )}
                      </div>

                      <div className="order-item-info">

                        <strong>{item.product_name}</strong>

                        <span>
                          Ordered quantity: {item.quantity}
                        </span>

                        {cancelledQuantity > 0 && (
                          <span className="cancelled-item-label">
                            Cancelled: {cancelledQuantity}
                          </span>
                        )}

                        {returnedQuantity > 0 && (
                          <span className="returned-item-label">
                            Returned: {returnedQuantity}
                          </span>
                        )}

                        <span className="remaining-item-label">
                          Remaining quantity: {remainingQuantity}
                        </span>

                        <span>
                          Price: {formatCurrency(item.price)}
                        </span>

                      </div>

                      <div className="order-item-total-container">

                        <strong className="order-item-total">
                          {formatCurrency(item.subtotal)}
                        </strong>

                        {remainingQuantity === 0 && (
                          <span className="cancelled-item-label">
                            No active quantity
                          </span>
                        )}

                      </div>

                    </div>
                  )
                })}

              </div>

            </div>

            {/* PRICE DETAILS */}
            <div className="order-modal-section order-price-section">

              <h3>Price Details</h3>

              <div>
                <span>Subtotal</span>
                <strong>
                  {formatCurrency(selectedOrder.subtotal)}
                </strong>
              </div>

              <div>
                <span>Shipping</span>
                <strong>
                  {formatCurrency(selectedOrder.shipping_charge)}
                </strong>
              </div>

              <div>
                <span>Tax</span>
                <strong>
                  {formatCurrency(selectedOrder.tax_amount)}
                </strong>
              </div>

              <div>
                <span>Discount</span>
                <strong className="order-discount">
                  - {formatCurrency(selectedOrder.discount_amount)}
                </strong>
              </div>

              {selectedOrder.coupon_code && (
                <div>
                  <span>Coupon</span>
                  <strong>{selectedOrder.coupon_code}</strong>
                </div>
              )}

              <div className="order-grand-total">
                <span>Total</span>
                <strong>
                  {formatCurrency(selectedOrder.total_amount)}
                </strong>
              </div>

            </div>

            {/* FOOTER */}
            <div className="order-modal-footer">

              <span>
                Payment method: {formatPaymentMethod(selectedOrder.payment_method)}
              </span>

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
              >
                Close
              </button>

            </div>

          </div>
        </div>
      )}

      {/* DELIVERY CONFIRMATION */}
      {pendingDeliveryOrder && (
        <AdminConfirmDialog
          title="Confirm delivery?"
          message={`Are you sure you want to mark order #${String(
            pendingDeliveryOrder.id
          ).padStart(5, '0')} as delivered? This action will update the order status.`}
          confirmLabel="Confirm Delivery"
          onCancel={() => setPendingDeliveryOrder(null)}
          onConfirm={confirmDelivery}
        />
      )}

    </AdminShell>
  )
}