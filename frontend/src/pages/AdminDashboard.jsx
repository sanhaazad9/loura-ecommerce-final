import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  IndianRupee,
  ShoppingBag,
  Users,
  Package,
  Clock,
  RefreshCw,
  ArrowUpRight,
  ChevronRight,
  TrendingUp,
  AlertCircle,
} from 'lucide-react'

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'

import AdminShell from './AdminShell'
import { adminApi } from './adminApi'
import './AdminDashboard.css'


const formatCurrency = (value) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value || 0))
}

function SalesTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const month = payload[0].payload
  return <div className="admin-dashboard-sales-tooltip">
    <strong>{month.month_label}</strong>
    <span>Revenue <b>{formatCurrency(month.total_sales)}</b></span>
    <span>Paid orders <b>{month.total_orders}</b></span>
  </div>
}


const formatDate = (date) => {
  if (!date) return '—'

  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}


const statusClass = (status) => {
  return String(status || '')
    .toLowerCase()
    .replaceAll(' ', '-')
}

const formatStatus = (status) => {
  if (!status) return '—'

  return String(status)
    .replaceAll('_', ' ')
    .replaceAll('-', ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}


function AdminDashboard() {
  const [dashboardData, setDashboardData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')


  async function loadDashboard(isRefresh = false) {
    if (isRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    setError('')

    try {
      const data = await adminApi('/dashboard/admin/')
      setDashboardData(data)
    } catch (err) {
      setError(err.message || 'Failed to load dashboard.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }


  useEffect(() => {
    loadDashboard()
  }, [])


  const summary = dashboardData?.summary || {}

  const stats = [
    {
      label: 'Paid revenue · all time',
      value: formatCurrency(summary.total_revenue),
      icon: IndianRupee,
      description: 'Paid orders minus completed refunds',
      className: 'revenue',
    },
    {
      label: 'Orders placed',
      value: summary.total_orders ?? 0,
      icon: ShoppingBag,
      description: 'Includes all order statuses',
      className: 'orders',
    },
    {
      label: 'Total Customers',
      value: summary.total_customers ?? 0,
      icon: Users,
      description: 'Registered customers',
      className: 'customers',
    },
    {
      label: 'Total Products',
      value: summary.total_products ?? 0,
      icon: Package,
      description: 'Products in your catalog',
      className: 'products',
    },
  ]


  const monthlySales = dashboardData?.monthly_sales || []
  const hasSales = monthlySales.some(month => Number(month.total_sales) > 0)
  const recentOrders = dashboardData?.recent_orders || []


  return (
    <AdminShell
      activePage="Dashboard"
      title="Dashboard"
    >

      <div className="admin-dashboard-page">

        {/* HEADER */}

        <div className="admin-dashboard-heading">

          <div>
            <p className="admin-dashboard-eyebrow">
              LOURE ADMIN OVERVIEW
            </p>

            <h1>Dashboard</h1>

            <p className="admin-dashboard-subtitle">
              Welcome back. Here's what's happening with your store.
            </p>
          </div>

          <button
            className="admin-dashboard-refresh"
            type="button"
            onClick={() => loadDashboard(true)}
            disabled={refreshing}
          >
            <RefreshCw
              size={15}
              className={refreshing ? 'refresh-spinning' : ''}
            />

            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>

        </div>


        {/* ERROR */}

        {error && (
          <div className="admin-dashboard-error">
            <AlertCircle size={18} />

            <div>
              <strong>Unable to load dashboard</strong>
              <p>{error}</p>
            </div>

            <button
              type="button"
              onClick={() => loadDashboard(true)}
            >
              Retry
            </button>
          </div>
        )}


        {/* STAT CARDS */}

        <div className="admin-dashboard-stats">

          {stats.map((stat) => {
            const Icon = stat.icon

            return (
              <div
                className={`admin-dashboard-stat ${stat.className}`}
                key={stat.label}
              >

                <div className="admin-dashboard-stat-top">

                  <span className="admin-dashboard-stat-icon">
                    <Icon size={19} />
                  </span>

                  <span className="admin-dashboard-stat-label">
                    {stat.label}
                  </span>

                </div>

                <h2>
                  {loading ? '—' : stat.value}
                </h2>

                <p>{stat.description}</p>

              </div>
            )
          })}

        </div>


        {/* PENDING ORDERS */}

        <div className="admin-dashboard-pending-card">

          <div className="admin-dashboard-pending-icon">
            <Clock size={20} />
          </div>

          <div className="admin-dashboard-pending-content">

            <span>Orders to process</span>

            <strong>
              {loading ? '—' : summary.pending_orders ?? 0}
            </strong>

            <small>
              Orders waiting for your action
            </small>

          </div>

          <div className="admin-dashboard-pending-badge">
            <Link to="/admin/orders">Review orders <ArrowUpRight size={13} /></Link>
          </div>

        </div>


        {/* SALES CHART */}

        <section className="admin-dashboard-card admin-dashboard-chart-card">

          <div className="admin-dashboard-card-header">

            <div>

              <h2>Sales by month</h2>
              <p>Money from paid orders, after completed refunds</p>

            </div>

            <div className="admin-dashboard-chart-period">
              Last 12 months
            </div>

          </div>


          <div className="admin-dashboard-chart">

            {loading ? (

              <div className="admin-dashboard-chart-empty">
                Loading sales data...
              </div>

            ) : !hasSales ? (

              <div className="admin-dashboard-chart-empty">
                <TrendingUp size={30} />

                <strong>No sales data yet</strong>

                <span>
                  Monthly sales will appear here after an order is paid.
                </span>
              </div>

            ) : (

              <ResponsiveContainer width="100%" height="100%">

                <BarChart
                  data={monthlySales}
                  margin={{
                    top: 10,
                    right: 12,
                    left: 8,
                    bottom: 5,
                  }}
                  barCategoryGap="28%"
                >
                  <CartesianGrid
                    stroke="#eee8df"
                    strokeDasharray="4 4"
                    vertical={false}
                  />


                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#918779', fontSize: 11 }}
                  />


                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#918779', fontSize: 11 }}
                    tickFormatter={value => `₹${Number(value).toLocaleString('en-IN')}`}
                    width={78}
                    allowDecimals={false}
                  />


                  <Tooltip content={<SalesTooltip />} cursor={{ fill: '#f8f4ec' }} />
                  <Bar dataKey="total_sales" fill="#aa8e5d" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>

              </ResponsiveContainer>

            )}

          </div>

        </section>


        {/* RECENT ORDERS */}

        <section className="admin-dashboard-card admin-dashboard-orders-card">

          <div className="admin-dashboard-card-header">

            <div>

              <div className="admin-dashboard-section-label">
                <ShoppingBag size={15} />
                ORDER ACTIVITY
              </div>

              <h2>Recent Orders</h2>

              <p>Latest orders from your customers</p>

            </div>

            <Link className="admin-dashboard-view-all" to="/admin/orders">
              View all orders <ArrowUpRight size={14} />
            </Link>

          </div>


          <div className="admin-dashboard-table-wrap">

            <table className="admin-dashboard-table">

              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Payment</th>
                  <th>Status</th>
                </tr>
              </thead>


              <tbody>

                {loading ? (

                  <tr>
                    <td colSpan="6" className="admin-dashboard-table-empty">
                      Loading orders...
                    </td>
                  </tr>

                ) : recentOrders.length === 0 ? (

                  <tr>
                    <td colSpan="6" className="admin-dashboard-table-empty">
                      No orders available yet.
                    </td>
                  </tr>

                ) : (

                  recentOrders.map((order) => (

                    <tr key={order.id}>

                      <td>
                        <strong className="admin-dashboard-order-number">
                          #{String(order.order_number || order.id).slice(0, 8).toUpperCase()}
                        </strong>
                      </td>

                      <td>
                        <span className="admin-dashboard-customer-name">
                          {order.customer}
                        </span>
                      </td>

                      <td>
                        {formatDate(order.order_date)}
                      </td>

                      <td>
                        <strong>
                          {formatCurrency(order.total_amount)}
                        </strong>
                      </td>

                      <td>
                        <span
                          className={`admin-dashboard-status payment ${statusClass(order.payment_status)}`}
                        >
                          {formatStatus(order.payment_status)}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`admin-dashboard-status order ${statusClass(order.order_status)}`}
                        >
                          {formatStatus(order.order_status)}
                        </span>
                      </td>

                    </tr>

                  ))

                )}

              </tbody>

            </table>

          </div>


          <div className="admin-dashboard-orders-footer">

            <span>
              Showing {loading ? '—' : recentOrders.length} recent orders
            </span>

            <Link className="admin-dashboard-orders-footer-note" to="/admin/orders">
              Manage orders <ChevronRight size={14} />
            </Link>

          </div>

        </section>


        {/* FOOTER */}

        <div className="admin-dashboard-footer">
          <span>Loura Admin</span>
          <span>Store overview & analytics</span>
        </div>

      </div>

    </AdminShell>
  )
}


export default AdminDashboard
