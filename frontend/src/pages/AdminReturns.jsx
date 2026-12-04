import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock3,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
  X,
} from 'lucide-react'

import AdminShell from './AdminShell'
import { adminApi, imageUrl } from './adminApi'
import './AdminReturns.css'

// ==========================================
// HELPERS
// ==========================================

const money = value =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

const dateLabel = value =>
  value
    ? new Date(value).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—'

const titleCase = value =>
  String(value || '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, char => char.toUpperCase())

// ==========================================
// ADMIN RETURNS COMPONENT
// ==========================================

export default function AdminReturns() {
  const [returns, setReturns] = useState([])
  const [cancellations, setCancellations] = useState([])
  const [refunds, setRefunds] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('all')
  const [statusFilter, setStatusFilter] = useState('')

  const [busyId, setBusyId] = useState(null)
  const [noteDrafts, setNoteDrafts] = useState({})
  const [expanded, setExpanded] = useState(null)

  const [refundReferences, setRefundReferences] = useState({})
  const [refundNotes, setRefundNotes] = useState({})
  const [refundMethods, setRefundMethods] = useState({})

  // ==========================================
  // LOAD REQUESTS
  // ==========================================

  const loadRequests = useCallback(async () => {
    setLoading(true)
    setError('')
    setNotice('')

    try {
      const [returnData, refundData, cancellationData] =
        await Promise.all([
          adminApi('/orders/admin/return-requests/'),
          adminApi('/orders/admin/refunds/'),
          adminApi('/orders/admin/cancellation-requests/'),
        ])

      setReturns(
        Array.isArray(returnData)
          ? returnData
          : returnData.results || []
      )

      setRefunds(
        Array.isArray(refundData)
          ? refundData
          : refundData.results || []
      )

      setCancellations(
        Array.isArray(cancellationData)
          ? cancellationData
          : cancellationData.results || []
      )
    } catch (err) {
      setError(
        err.message ||
        'Unable to load return and cancellation requests.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadRequests()
  }, [loadRequests])

  // ==========================================
  // COUNTS AND FILTERS
  // ==========================================

  const pendingCount = returns.filter(
    item => item.status === 'pending'
  ).length

  const approvedCount = returns.filter(
    item => item.status === 'approved'
  ).length

  const pendingRefundCount = refunds.filter(
    item =>
      ['paid', 'partially_refunded'].includes(item.payment_status) &&
      ['pending', 'failed'].includes(item.status)
  ).length

  const filteredReturns = useMemo(
    () =>
      returns.filter(
        item => !statusFilter || item.status === statusFilter
      ),
    [returns, statusFilter]
  )

  const matchingReturns = filteredReturns.filter(item =>
    `${item.order_number || item.order}
    ${item.customer_name || ''}
    ${item.customer_phone || ''}
    ${item.reason || ''}
    ${(item.items || []).map(product => product.product_name).join(' ')}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  )

  const matchingCancellations = cancellations.filter(item =>
    `${item.order_number}
    ${item.delivery_name}
    ${item.delivery_phone}
    ${item.cancellation_reason || ''}
    ${(item.items || []).map(product => product.product_name).join(' ')}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  )

  const matchingRefunds = refunds.filter(item =>
    (!statusFilter || item.status === statusFilter) &&
    `${item.order_number || item.order}
    ${item.customer_name || ''}
    ${item.customer_phone || ''}
    ${item.payment_method || ''}
    ${(item.items || []).map(product => product.product_name).join(' ')}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  )

  // ==========================================
  // UPDATE RETURN REQUEST
  // ==========================================

  async function updateReturn(item, nextStatus) {
    setBusyId(item.id)
    setError('')
    setNotice('')

    try {
      await adminApi(
        `/orders/admin/return-requests/${item.id}/`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            admin_note: noteDrafts[item.id] || '',
          }),
        }
      )

      setReturns(current =>
        current.map(entry =>
          entry.id === item.id
            ? {
                ...entry,
                status: nextStatus,
                admin_note: noteDrafts[item.id] || '',
              }
            : entry
        )
      )

      if (nextStatus === 'completed') {
        const refundData = await adminApi(
          '/orders/admin/refunds/'
        )

        setRefunds(
          Array.isArray(refundData)
            ? refundData
            : refundData.results || []
        )
      }

      setNotice(
        `Return for order ${
          item.order_number || `#${item.order}`
        } marked ${titleCase(nextStatus).toLowerCase()}.`
      )
    } catch (err) {
      setError(
        err.message || 'Unable to update return request.'
      )
    } finally {
      setBusyId(null)
    }
  }

  // ==========================================
  // PROCESS REFUND
  // ==========================================

  async function processRefund(refund) {
    const method =
      refundMethods[refund.id] ||
      (refund.payment_method === 'razorpay'
        ? 'razorpay'
        : 'wallet')

    const amount = refund.amount

    if (
      !Number.isFinite(Number(amount)) ||
      Number(amount) <= 0
    ) {
      setError('Enter a valid refund amount.')
      return
    }

    if (
      method === 'manual' &&
      !refundReferences[refund.id]?.trim()
    ) {
      setError(
        'Enter the bank or UPI transfer reference.'
      )
      return
    }

    setBusyId(`refund-${refund.id}`)
    setError('')
    setNotice('')

    try {
      const result = await adminApi(
        `/orders/admin/refunds/${refund.id}/`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status:
              method === 'razorpay'
                ? 'processing'
                : 'completed',

            amount,

            refund_method: method,

            refund_reference:
              method === 'manual'
                ? refundReferences[refund.id]
                : '',

            admin_note: refundNotes[refund.id] || '',
          }),
        }
      )

      const savedRefund = result.refund

      setRefunds(current =>
        current.map(entry =>
          entry.id === refund.id
            ? { ...entry, ...savedRefund }
            : entry
        )
      )

      setNotice(
        method === 'wallet'
          ? 'Refund successfully credited to customer wallet!'
          : method === 'razorpay'
            ? 'Refund submitted to Razorpay.'
            : 'Manual refund recorded successfully.'
      )

    } catch (err) {
      setError(
        err.message || 'Unable to process refund.'
      )
    } finally {
      setBusyId(null)
    }
  }

  // ==========================================
  // RETURN / CANCELLATION CARD
  // ==========================================

  function requestCard(item, kind) {
    const isReturn = kind === 'return'
    const status = isReturn ? item.status : 'cancelled'
    const id = item.id

    const isExpanded =
      expanded === `${kind}-${id}`

    const products = item.items || []

    const returnNote =
      item.status === 'approved'
        ? item.payment_status === 'paid'
          ? 'Approved. Confirm receipt of the returned item to queue the refund.'
          : 'Approved. Payment is still pending, so no refund can be issued yet.'

        : item.status === 'pending'
          ? 'Review this delivered order and payment before deciding.'

          : item.status === 'completed'
            ? ['paid', 'partially_refunded'].includes(
                item.payment_status
              )
              ? 'Return complete. The refund has been credited to the customer’s wallet.'
              : 'Return complete. No refund was created because payment is pending.'

            : item.admin_note || 'Request rejected.'

    return (
      <article
        className="admin-return-request"
        key={`${kind}-${id}`}
      >
        <div className="admin-return-request-top">
          <div className="admin-return-order">
            <span className="return-icon">
              <RotateCcw size={16} />
            </span>

            <div>
              <strong>
                Order {item.order_number || `#${item.order}`}
              </strong>

              <small>
                {isReturn
                  ? `Return requested ${dateLabel(item.created_at)}`
                  : `Cancelled ${dateLabel(
                      item.created_at || item.order_date
                    )}`}
              </small>
            </div>
          </div>

          <span className={`return-status ${status}`}>
            {titleCase(status)}
          </span>
        </div>

        <div className="admin-return-request-body">
          <div className="return-customer-block">
            <small>CUSTOMER</small>
            <strong>
              {item.customer_name ||
                item.delivery_name ||
                'Customer'}
            </strong>
            <span>
              {item.customer_phone ||
                item.delivery_phone ||
                '—'}
            </span>
          </div>

          <div className="return-products-block">
            <small>PRODUCTS</small>

            {products.length ? (
              products.map(product => (
                <div
                  className="return-product"
                  key={product.id}
                >
                  <img
                    src={imageUrl(product.product_image)}
                    alt=""
                    onError={event => {
                      event.currentTarget.style.visibility =
                        'hidden'
                    }}
                  />

                  <span>
                    <strong>{product.product_name}</strong>
                    <small>
                      Qty {product.quantity} ·{' '}
                      {money(product.subtotal)}
                    </small>
                  </span>
                </div>
              ))
            ) : (
              <span className="return-muted">
                Product details unavailable
              </span>
            )}
          </div>

          <div className="return-amount-block">
            <small>
              {isReturn ? 'ORDER AMOUNT' : 'ORDER TOTAL'}
            </small>

            <strong>{money(item.total_amount)}</strong>
            <span>
              {titleCase(item.payment_status || '')}
            </span>
          </div>
        </div>

        <div className="admin-return-reason">
          <span>
            {isReturn
              ? 'Return reason'
              : 'Cancellation reason'}
          </span>

          <p>
            {item.reason ||
              item.cancellation_reason ||
              'No reason was provided.'}
          </p>
        </div>

        {isReturn && (
          <div className="admin-return-note">
            <label htmlFor={`note-${item.id}`}>
              Internal note <span>Optional</span>
            </label>

            <textarea
              id={`note-${item.id}`}
              rows="2"
              value={
                noteDrafts[item.id] ??
                item.admin_note ??
                ''
              }
              onChange={event =>
                setNoteDrafts(current => ({
                  ...current,
                  [item.id]: event.target.value,
                }))
              }
              placeholder="Add a note for your team"
            />
          </div>
        )}

        <footer className="admin-return-request-footer">
          <span>
            {isReturn
              ? returnNote
              : 'Cancellation recorded on the order.'}
          </span>

          <button
            type="button"
            className="return-details-toggle"
            onClick={() =>
              setExpanded(
                isExpanded ? null : `${kind}-${id}`
              )
            }
          >
            {isExpanded ? 'Hide details' : 'Details'}
            <ChevronDown size={14} />
          </button>
        </footer>

        {isExpanded && (
          <div className="admin-return-detail-panel">
            <div>
              <small>Order status</small>
              <strong>
                {titleCase(item.order_status)}
              </strong>
            </div>

            <div>
              <small>Payment</small>
              <strong>
                {titleCase(item.payment_status || '—')}
              </strong>
            </div>

            <div>
              <small>Customer contact</small>
              <strong>
                {item.customer_phone ||
                  item.delivery_phone ||
                  '—'}
              </strong>
            </div>
          </div>
        )}

        {isReturn && (
          <div className="admin-return-actions">
            {item.status === 'pending' && (
              <>
                <button
                  type="button"
                  className="return-reject"
                  disabled={busyId === item.id}
                  onClick={() =>
                    updateReturn(item, 'rejected')
                  }
                >
                  <X size={14} />
                  Reject
                </button>

                <button
                  type="button"
                  className="return-approve"
                  disabled={busyId === item.id}
                  onClick={() =>
                    updateReturn(item, 'approved')
                  }
                >
                  <Check size={14} />
                  {busyId === item.id
                    ? 'Saving…'
                    : 'Approve return'}
                </button>
              </>
            )}

            {item.status === 'approved' && (
              <button
                type="button"
                className="return-approve"
                disabled={busyId === item.id}
                onClick={() =>
                  updateReturn(item, 'completed')
                }
              >
                <PackageCheck size={14} />
                {busyId === item.id
                  ? 'Saving…'
                  : 'Confirm item received'}
              </button>
            )}

            {['rejected', 'completed'].includes(
              item.status
            ) && (
              <span className="return-closed-label">
                {item.status === 'completed'
                  ? 'Return completed'
                  : 'Request rejected'}
              </span>
            )}
          </div>
        )}
      </article>
    )
  }

  // ==========================================
  // REFUND CARD
  // ==========================================

  function refundCard(refund) {
    const busy =
      busyId === `refund-${refund.id}`

    const gateway =
      refund.payment_method === 'razorpay'

    const selectedMethod =
      refundMethods[refund.id] ||
      (gateway ? 'razorpay' : 'wallet')

    const canProcess =
      ['paid', 'partially_refunded'].includes(
        refund.payment_status
      ) &&
      (
        refund.status === 'pending' ||
        (
          refund.status === 'failed' &&
          !refund.refund_reference
        )
      )

    return (
      <article
        className="admin-return-request admin-refund-request"
        key={`refund-${refund.id}`}
      >
        <div className="admin-return-request-top">
          <div className="admin-return-order">
            <span className="return-icon">
              <Wallet size={16} />
            </span>

            <div>
              <strong>
                Refund · Order{' '}
                {refund.order_number || `#${refund.order}`}
              </strong>

              <small>
                {refund.customer_name || 'Customer'} ·{' '}
                {titleCase(refund.payment_method)} ·{' '}
                {dateLabel(refund.created_at)}
              </small>
            </div>
          </div>

          <span className={`return-status ${refund.status}`}>
            {titleCase(refund.status)}
          </span>
        </div>

        <div className="admin-return-request-body">
          <div className="return-customer-block">
            <small>PAYMENT</small>

            <strong>
              {titleCase(refund.payment_status)}
            </strong>

            <span>
              {gateway
                ? 'Razorpay gateway'
                : 'Cash on delivery'}
            </span>
          </div>

          <div className="return-products-block">
            <small>ORDER ITEMS</small>

            {(refund.items || []).map(item => (
              <div
                className="return-product"
                key={item.id}
              >
                <img
                  src={imageUrl(item.product_image)}
                  alt=""
                  onError={event => {
                    event.currentTarget.style.visibility =
                      'hidden'
                  }}
                />

                <span>
                  <strong>{item.product_name}</strong>
                  <small>Qty {item.quantity}</small>
                </span>
              </div>
            ))}
          </div>

          <div className="return-amount-block">
            <small>REFUND AMOUNT</small>
            <strong>{money(refund.amount)}</strong>
            <span>
              Order total {money(refund.total_amount)}
            </span>
          </div>
        </div>

        {refund.admin_note && (
          <div className="admin-return-reason">
            <span>Reason / Admin note</span>
            <p>{refund.admin_note}</p>
          </div>
        )}

        {/* REFUND FORM */}

        {canProcess && (
          <div className="admin-refund-form">

            <label>
              Refund amount (₹)
              <input
                type="text"
                value={money(refund.amount)}
                readOnly
              />
            </label>

            <label>
              Refund method

              <select
                value={selectedMethod}
                onChange={event =>
                  setRefundMethods(current => ({
                    ...current,
                    [refund.id]: event.target.value,
                  }))
                }
              >
                <option value="wallet">
                  Loura Wallet
                </option>

                <option value="razorpay">
                  Razorpay
                </option>

                <option value="manual">
                  Manual Bank / UPI
                </option>
              </select>
            </label>

            {selectedMethod === 'manual' && (
              <label>
                UPI / Bank transfer reference

                <input
                  value={
                    refundReferences[refund.id] || ''
                  }
                  onChange={event =>
                    setRefundReferences(current => ({
                      ...current,
                      [refund.id]: event.target.value,
                    }))
                  }
                  placeholder="Enter transfer reference"
                />
              </label>
            )}

            <label>
              Admin note (optional)

              <input
                value={refundNotes[refund.id] || ''}
                onChange={event =>
                  setRefundNotes(current => ({
                    ...current,
                    [refund.id]: event.target.value,
                  }))
                }
                placeholder="Enter refund note"
              />
            </label>

          </div>
        )}

        {/* REFUND FOOTER */}

        <footer className="admin-return-request-footer">
          <span>
            {!canProcess
              ? refund.status === 'completed'
                ? `Refund completed through ${titleCase(
                    refund.refund_method || 'wallet'
                  )}.`
                : refund.payment_status !== 'paid' &&
                  refund.payment_status !== 'partially_refunded'
                  ? 'Refund is blocked until payment is confirmed.'
                  : 'No further action available.'

              : selectedMethod === 'wallet'
                ? 'The refund amount will be credited to the customer’s Loura wallet.'
                : selectedMethod === 'razorpay'
                  ? 'This action sends the refund request to Razorpay.'
                  : 'Send the money manually first, then record the transfer reference.'}
          </span>

          {canProcess ? (
            <button
              type="button"
              className="return-approve"
              disabled={busy}
              onClick={() => processRefund(refund)}
            >
              {busy
                ? 'Processing…'
                : selectedMethod === 'wallet'
                  ? 'Credit to Wallet'
                  : selectedMethod === 'razorpay'
                    ? 'Refund through Razorpay'
                    : 'Record manual refund'}
            </button>
          ) : (
            <span className="return-closed-label">
              {refund.refund_reference
                ? `Reference: ${refund.refund_reference}`
                : 'No further action available'}
            </span>
          )}
        </footer>
      </article>
    )
  }

  // ==========================================
  // MAIN UI
  // ==========================================

  return (
    <AdminShell
      activePage="Returns & Cancellations"
      title="Returns & Cancellations"
    >
      <main className="admin-returns-page">

        {/* HEADER */}

        <header className="admin-returns-heading">
          <div>
            <p>AFTER-SALES MANAGEMENT</p>
            <h1>Returns &amp; cancellations</h1>
            <span>
              Review customer return requests and track cancelled orders.
            </span>
          </div>

          <button
            type="button"
            className="admin-returns-refresh"
            onClick={loadRequests}
            disabled={loading}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </header>

        {/* STATS */}

        <section className="admin-returns-stats">

          <article>
            <span className="returns-stat-icon pending">
              <Clock3 size={17} />
            </span>
            <div>
              <small>Pending returns</small>
              <strong>
                {loading ? '—' : pendingCount}
              </strong>
            </div>
          </article>

          <article>
            <span className="returns-stat-icon approved">
              <Check size={17} />
            </span>
            <div>
              <small>Approved returns</small>
              <strong>
                {loading ? '—' : approvedCount}
              </strong>
            </div>
          </article>

          <article>
            <span className="returns-stat-icon cancelled">
              <X size={17} />
            </span>
            <div>
              <small>Cancelled items</small>
              <strong>
                {loading ? '—' : cancellations.length}
              </strong>
            </div>
          </article>

          <article>
            <span className="returns-stat-icon refund">
              <Wallet size={17} />
            </span>
            <div>
              <small>Refunds to process</small>
              <strong>
                {loading ? '—' : pendingRefundCount}
              </strong>
            </div>
          </article>

        </section>

        {/* REQUESTS CARD */}

        <section className="admin-returns-card">

          <div className="admin-returns-toolbar">
            <div>
              <h2>
                {tab === 'refunds'
                  ? 'Refund processing'
                  : 'Requests'}
              </h2>

              <p>
                {tab === 'refunds'
                  ? 'Validate payment and process eligible refunds.'
                  : 'Review return requests before approving any refund.'}
              </p>
            </div>

            <label className="admin-returns-search">
              <Search size={15} />

              <input
                value={search}
                onChange={event =>
                  setSearch(event.target.value)
                }
                placeholder="Search order, customer or product"
              />
            </label>
          </div>

          {/* TABS AND FILTER */}

          <div className="admin-returns-filters">

            <div
              role="group"
              aria-label="Request type"
            >
              {[
                ['all', 'All activity'],
                ['returns', 'Returns'],
                ['cancellations', 'Cancellations'],
                ['refunds', 'Refunds'],
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  className={
                    tab === value ? 'active' : ''
                  }
                  onClick={() => setTab(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter request status"
              value={statusFilter}
              onChange={event =>
                setStatusFilter(event.target.value)
              }
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="processing">Processing</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
              <option value="rejected">Rejected</option>
            </select>

          </div>

          {/* ALERTS */}

          {error && (
            <p
              className="admin-returns-alert error"
              role="alert"
            >
              <AlertCircle size={14} />
              {error}
            </p>
          )}

          {notice && (
            <p
              className="admin-returns-alert success"
              role="status"
            >
              {notice}
            </p>
          )}

          {/* REQUEST LIST */}

          <div className="admin-return-list">

            {loading ? (
              <div className="admin-return-empty">
                Loading requests…
              </div>
            ) : (
              <>
                {(tab === 'all' || tab === 'returns') &&
                  matchingReturns.map(item =>
                    requestCard(item, 'return')
                  )}

                {(tab === 'all' || tab === 'cancellations') &&
                  !statusFilter &&
                  matchingCancellations.map(item =>
                    requestCard(item, 'cancellation')
                  )}

                {(tab === 'all' || tab === 'refunds') &&
                  matchingRefunds.map(refundCard)}

                {(
                  (
                    tab === 'all' &&
                    !matchingReturns.length &&
                    (!statusFilter &&
                      !matchingCancellations.length) &&
                    !matchingRefunds.length
                  ) ||
                  (
                    tab === 'returns' &&
                    !matchingReturns.length
                  ) ||
                  (
                    tab === 'cancellations' &&
                    (!matchingCancellations.length ||
                      !!statusFilter)
                  ) ||
                  (
                    tab === 'refunds' &&
                    !matchingRefunds.length
                  )
                ) && (
                  <div className="admin-return-empty">
                    <RotateCcw size={25} />

                    <strong>No matching requests</strong>

                    <span>
                      Returns, cancellations, and refund records
                      appear here after they’re submitted.
                    </span>
                  </div>
                )}
              </>
            )}

          </div>
        </section>
      </main>
    </AdminShell>
  )
}