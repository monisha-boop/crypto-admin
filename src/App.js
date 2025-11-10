import React, { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import "./App.css";

// Supabase configuration
const SUPABASE_URL = "https://ahvsldvzvyprxxoxuxxp.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFodnNsZHZ6dnlwcnh4b3h1eHhwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjIwNTMwMjUsImV4cCI6MjA3NzYyOTAyNX0.ClksEL-A7eGxHTPwSeYGon8_otAixSceM3SoQszh3PU";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function AdminPanel() {
  const [activeTab, setActiveTab] = useState("payments");
  const [payments, setPayments] = useState([]);
  const [withdraws, setWithdraws] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [darkMode, setDarkMode] = useState(true);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const perPage = isMobile ? 5 : 7;

  // Mobile detection
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Data fetch functions
  useEffect(() => {
    fetchAllData();
    
    // Real-time subscriptions
    const paymentsChannel = supabase
      .channel("realtime-payments")
      .on("postgres_changes", { event: "*", schema: "public", table: "user_payments" }, 
        () => fetchPayments()
      )
      .subscribe();

    const withdrawsChannel = supabase
      .channel("realtime-withdraws")
      .on("postgres_changes", { event: "*", schema: "public", table: "withdraws" }, 
        () => fetchWithdraws()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(paymentsChannel);
      supabase.removeChannel(withdrawsChannel);
    };
  }, []);

  async function fetchAllData() {
    setLoading(true);
    try {
      await Promise.all([fetchPayments(), fetchWithdraws(), fetchUsers()]);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
    setLoading(false);
  }

  async function fetchPayments() {
    try {
      const { data, error } = await supabase
        .from("user_payments")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setPayments(data || []);
    } catch (error) {
      console.error("Error fetching payments:", error);
    }
  }

  async function fetchWithdraws() {
    try {
      const { data, error } = await supabase
        .from("withdraws")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setWithdraws(data || []);
    } catch (error) {
      console.error("Error fetching withdraws:", error);
    }
  }

  async function fetchUsers() {
    try {
      // Since we don't have profiles table, we'll get unique users from payments and withdraws
      const paymentUsers = payments.map(p => ({ id: p.user_id, type: 'payment' }));
      const withdrawUsers = withdraws.map(w => ({ id: w.user_id, type: 'withdraw' }));
      
      const allUsers = [...paymentUsers, ...withdrawUsers];
      const uniqueUsers = allUsers.filter((user, index, self) => 
        index === self.findIndex(u => u.id === user.id)
      );
      
      setUsers(uniqueUsers);
    } catch (error) {
      console.error("Error fetching users:", error);
    }
  }

  // Update users when payments or withdraws change
  useEffect(() => {
    if (payments.length > 0 || withdraws.length > 0) {
      fetchUsers();
    }
  }, [payments, withdraws]);

  // Payment status update
  async function updatePaymentStatus(id, newStatus) {
    try {
      const { error } = await supabase
        .from("user_payments")
        .update({ 
          status: newStatus,
          updated_at: new Date().toISOString()
        })
        .eq("id", id);

      if (error) throw error;
      
      setPayments(prev => prev.map(p => p.id === id ? { ...p, status: newStatus } : p));
      alert(`Payment ${newStatus} successfully! ✅`);
    } catch (error) {
      console.error("Update error:", error);
      alert("Status update failed ❌");
    }
  }

  // Withdraw status update
  async function updateWithdrawStatus(id, newStatus) {
    try {
      const { error } = await supabase
        .from("withdraws")
        .update({ 
          status: newStatus
        })
        .eq("id", id);

      if (error) throw error;
      
      setWithdraws(prev => prev.map(w => w.id === id ? { ...w, status: newStatus } : w));
      alert(`Withdraw ${newStatus} successfully! ✅`);
    } catch (error) {
      console.error("Withdraw update error:", error);
      alert("Withdraw update failed ❌");
    }
  }

  // Delete user function (from payments and withdraws)
  async function deleteUser(userId) {
    if (!window.confirm("Are you sure you want to delete all data for this user?")) return;
    
    try {
      // Delete user's payments
      const { error: paymentError } = await supabase
        .from("user_payments")
        .delete()
        .eq("user_id", userId);

      if (paymentError) throw paymentError;

      // Delete user's withdraws
      const { error: withdrawError } = await supabase
        .from("withdraws")
        .delete()
        .eq("user_id", userId);

      if (withdrawError) throw withdrawError;
      
      // Update local state
      setPayments(prev => prev.filter(payment => payment.user_id !== userId));
      setWithdraws(prev => prev.filter(withdraw => withdraw.user_id !== userId));
      setUsers(prev => prev.filter(user => user.id !== userId));
      
      alert("User data deleted successfully! ✅");
    } catch (error) {
      console.error("Delete user error:", error);
      alert("User deletion failed ❌");
    }
  }

  // Filter data based on active tab
  const getFilteredData = () => {
    const data = activeTab === "payments" ? payments : 
                 activeTab === "withdraws" ? withdraws : 
                 users;

    return data.filter(item => {
      const searchTerm = search.toLowerCase().trim();
      
      if (activeTab === "payments") {
        return (
          item.transaction_id?.toLowerCase().includes(searchTerm) ||
          item.plan_name?.toLowerCase().includes(searchTerm) ||
          item.method?.toLowerCase().includes(searchTerm) ||
          item.user_id?.toLowerCase().includes(searchTerm)
        );
      } else if (activeTab === "withdraws") {
        return (
          item.user_id?.toLowerCase().includes(searchTerm)
        );
      } else {
        return (
          item.id?.toLowerCase().includes(searchTerm)
        );
      }
    }).filter(item => {
      if (filter === "all" || activeTab === "users") return true;
      return item.status === filter;
    });
  };

  const filteredData = getFilteredData();
  const paginated = filteredData.slice((page - 1) * perPage, page * perPage);
  const totalPages = Math.ceil(filteredData.length / perPage);

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    if (isMobile) {
      return date.toLocaleDateString();
    }
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };

  // Render different content based on active tab
  const renderContent = () => {
    switch (activeTab) {
      case "payments":
        return renderPayments();
      case "withdraws":
        return renderWithdraws();
      case "users":
        return renderUsers();
      default:
        return renderPayments();
    }
  };

  // Payments render function
  const renderPayments = () => {
    if (paginated.length === 0) {
      return <div className="no-data">📭 No payment records found</div>;
    }

    return (
      <div className={isMobile ? "mobile-cards-container" : "table-container"}>
        {isMobile ? (
          paginated.map(payment => (
            <div key={payment.id} className="mobile-card">
              <div className="card-header">
                <div className="card-id">Payment #{payment.id}</div>
                <span className={`status ${payment.status}`}>
                  {payment.status?.toUpperCase()}
                </span>
              </div>
              <div className="card-body">
                <div className="card-row">
                  <span className="label">User ID:</span>
                  <span className="value">{payment.user_id || 'N/A'}</span>
                </div>
                <div className="card-row">
                  <span className="label">Plan:</span>
                  <span className="value">{payment.plan_name || 'N/A'}</span>
                </div>
                <div className="card-row">
                  <span className="label">Method:</span>
                  <span className="value">{payment.method}</span>
                </div>
                <div className="card-row">
                  <span className="label">Amount:</span>
                  <span className="value amount">${payment.amount}</span>
                </div>
                <div className="card-row">
                  <span className="label">Txn ID:</span>
                  <span className="value transaction-id">{payment.transaction_id}</span>
                </div>
                <div className="card-row">
                  <span className="label">Date:</span>
                  <span className="value">{formatDate(payment.created_at)}</span>
                </div>
              </div>
              {payment.status === 'pending' && (
                <div className="card-actions">
                  <button 
                    className="approve-btn mobile-btn" 
                    onClick={() => {
                      if (window.confirm('Approve this payment?')) {
                        updatePaymentStatus(payment.id, "approved");
                      }
                    }}
                  >
                    ✅ Approve
                  </button>
                  <button 
                    className="reject-btn mobile-btn" 
                    onClick={() => {
                      if (window.confirm('Reject this payment?')) {
                        updatePaymentStatus(payment.id, "rejected");
                      }
                    }}
                  >
                    ❌ Reject
                  </button>
                </div>
              )}
            </div>
          ))
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>User ID</th>
                <th>Plan</th>
                <th>Method</th>
                <th>Amount</th>
                <th>Txn ID</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map(payment => (
                <tr key={payment.id}>
                  <td>{payment.id}</td>
                  <td className="transaction-id">{payment.user_id || 'N/A'}</td>
                  <td>{payment.plan_name || 'N/A'}</td>
                  <td>{payment.method}</td>
                  <td>${payment.amount}</td>
                  <td className="transaction-id">{payment.transaction_id}</td>
                  <td>
                    <span className={`status ${payment.status}`}>
                      {payment.status?.toUpperCase()}
                    </span>
                  </td>
                  <td>{formatDate(payment.created_at)}</td>
                  <td>
                    {payment.status === 'pending' ? (
                      <>
                        <button 
                          className="approve-btn" 
                          onClick={() => {
                            if (window.confirm('Approve this payment?')) {
                              updatePaymentStatus(payment.id, "approved");
                            }
                          }}
                        >
                          ✅
                        </button>
                        <button 
                          className="reject-btn" 
                          onClick={() => {
                            if (window.confirm('Reject this payment?')) {
                              updatePaymentStatus(payment.id, "rejected");
                            }
                          }}
                        >
                          ❌
                        </button>
                      </>
                    ) : (
                      <span className="action-completed">
                        {payment.status === 'approved' ? '✅ Approved' : '❌ Rejected'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    );
  };

  // Withdraws render function
  const renderWithdraws = () => {
    if (paginated.length === 0) {
      return <div className="no-data">📭 No withdraw records found</div>;
    }

    return (
      <div className={isMobile ? "mobile-cards-container" : "table-container"}>
        {isMobile ? (
          paginated.map(withdraw => (
            <div key={withdraw.id} className="mobile-card">
              <div className="card-header">
                <div className="card-id">Withdraw #{withdraw.id}</div>
                <span className={`status ${withdraw.status}`}>
                  {withdraw.status?.toUpperCase()}
                </span>
              </div>
              <div className="card-body">
                <div className="card-row">
                  <span className="label">User ID:</span>
                  <span className="value">{withdraw.user_id || 'N/A'}</span>
                </div>
                <div className="card-row">
                  <span className="label">Amount:</span>
                  <span className="value amount">${withdraw.amount}</span>
                </div>
                <div className="card-row">
                  <span className="label">Date:</span>
                  <span className="value">{formatDate(withdraw.created_at)}</span>
                </div>
              </div>
              {withdraw.status === 'pending' && (
                <div className="card-actions">
                  <button 
                    className="approve-btn mobile-btn" 
                    onClick={() => {
                      if (window.confirm('Approve this withdraw?')) {
                        updateWithdrawStatus(withdraw.id, "approved");
                      }
                    }}
                  >
                    ✅ Approve
                  </button>
                  <button 
                    className="reject-btn mobile-btn" 
                    onClick={() => {
                      if (window.confirm('Reject this withdraw?')) {
                        updateWithdrawStatus(withdraw.id, "rejected");
                      }
                    }}
                  >
                    ❌ Reject
                  </button>
                </div>
              )}
            </div>
          ))
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>User ID</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map(withdraw => (
                <tr key={withdraw.id}>
                  <td>{withdraw.id}</td>
                  <td className="transaction-id">{withdraw.user_id || 'N/A'}</td>
                  <td>${withdraw.amount}</td>
                  <td>
                    <span className={`status ${withdraw.status}`}>
                      {withdraw.status?.toUpperCase()}
                    </span>
                  </td>
                  <td>{formatDate(withdraw.created_at)}</td>
                  <td>
                    {withdraw.status === 'pending' ? (
                      <>
                        <button 
                          className="approve-btn" 
                          onClick={() => {
                            if (window.confirm('Approve this withdraw?')) {
                              updateWithdrawStatus(withdraw.id, "approved");
                            }
                          }}
                        >
                          ✅
                        </button>
                        <button 
                          className="reject-btn" 
                          onClick={() => {
                            if (window.confirm('Reject this withdraw?')) {
                              updateWithdrawStatus(withdraw.id, "rejected");
                            }
                          }}
                        >
                          ❌
                        </button>
                      </>
                    ) : (
                      <span className="action-completed">
                        {withdraw.status === 'approved' ? '✅ Approved' : '❌ Rejected'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    );
  };

  // Users render function
  const renderUsers = () => {
    if (paginated.length === 0) {
      return <div className="no-data">📭 No users found</div>;
    }

    return (
      <div className={isMobile ? "mobile-cards-container" : "table-container"}>
        {isMobile ? (
          paginated.map(user => (
            <div key={user.id} className="mobile-card">
              <div className="card-header">
                <div className="card-id">User</div>
                <span className="status basic">
                  USER
                </span>
              </div>
              <div className="card-body">
                <div className="card-row">
                  <span className="label">User ID:</span>
                  <span className="value transaction-id">{user.id}</span>
                </div>
                <div className="card-row">
                  <span className="label">Payments:</span>
                  <span className="value">
                    {payments.filter(p => p.user_id === user.id).length}
                  </span>
                </div>
                <div className="card-row">
                  <span className="label">Withdraws:</span>
                  <span className="value">
                    {withdraws.filter(w => w.user_id === user.id).length}
                  </span>
                </div>
              </div>
              <div className="card-actions">
                <button 
                  className="delete-btn mobile-btn" 
                  onClick={() => {
                    if (window.confirm('Delete all data for this user?')) {
                      deleteUser(user.id);
                    }
                  }}
                >
                  🗑️ Delete User
                </button>
              </div>
            </div>
          ))
        ) : (
          <table>
            <thead>
              <tr>
                <th>User ID</th>
                <th>Total Payments</th>
                <th>Total Withdraws</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map(user => (
                <tr key={user.id}>
                  <td className="transaction-id">{user.id}</td>
                  <td>{payments.filter(p => p.user_id === user.id).length}</td>
                  <td>{withdraws.filter(w => w.user_id === user.id).length}</td>
                  <td>
                    <button 
                      className="delete-btn" 
                      onClick={() => {
                        if (window.confirm('Delete all data for this user?')) {
                          deleteUser(user.id);
                        }
                      }}
                    >
                      🗑️ Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    );
  };

  return (
    <div className={`dashboard-container ${darkMode ? "dark" : "light"} ${isMobile ? "mobile-view" : ""}`}>
      <header className="dashboard-header">
        <div className="header-main">
          <h1>{isMobile ? "💼 Admin" : "💼 Admin Panel - User Management"}</h1>
          <div className="mobile-indicator">
            {isMobile && "📱"}
          </div>
        </div>
        
        <div className="header-actions">
          <button onClick={fetchAllData} className="refresh-btn">
            {isMobile ? "🔄" : "🔄 Refresh"}
          </button>
          <label className="theme-toggle">
            <input
              type="checkbox"
              checked={darkMode}
              onChange={() => setDarkMode(!darkMode)}
            />
            <span className="slider"></span>
          </label>
        </div>
      </header>

      {/* Tab Navigation */}
      <div className="tab-navigation">
        <button 
          className={`tab-btn ${activeTab === "payments" ? "active" : ""}`}
          onClick={() => { setActiveTab("payments"); setPage(1); }}
        >
          💳 Payments
        </button>
        <button 
          className={`tab-btn ${activeTab === "withdraws" ? "active" : ""}`}
          onClick={() => { setActiveTab("withdraws"); setPage(1); }}
        >
          💰 Withdraws
        </button>
        <button 
          className={`tab-btn ${activeTab === "users" ? "active" : ""}`}
          onClick={() => { setActiveTab("users"); setPage(1); }}
        >
          👥 Users
        </button>
      </div>

      {/* Stats Overview */}
      {!isMobile && (
        <div className="stats-overview">
          <div className="stat-card">
            <h3>Total Users</h3>
            <span className="stat-number">{users.length}</span>
          </div>
          <div className="stat-card">
            <h3>Pending Payments</h3>
            <span className="stat-number pending">
              {payments.filter(p => p.status === 'pending').length}
            </span>
          </div>
          <div className="stat-card">
            <h3>Pending Withdraws</h3>
            <span className="stat-number pending">
              {withdraws.filter(w => w.status === 'pending').length}
            </span>
          </div>
          <div className="stat-card">
            <h3>Total Payments</h3>
            <span className="stat-number approved">
              {payments.length}
            </span>
          </div>
        </div>
      )}

      {/* Mobile Stats Summary */}
      {isMobile && (
        <div className="mobile-stats">
          <div className="mobile-stat">
            <span className="mobile-stat-number">{users.length}</span>
            <span className="mobile-stat-label">Users</span>
          </div>
          <div className="mobile-stat">
            <span className="mobile-stat-number pending">
              {payments.filter(p => p.status === 'pending').length}
            </span>
            <span className="mobile-stat-label">Payments</span>
          </div>
          <div className="mobile-stat">
            <span className="mobile-stat-number pending">
              {withdraws.filter(w => w.status === 'pending').length}
            </span>
            <span className="mobile-stat-label">Withdraws</span>
          </div>
        </div>
      )}

      {/* Search and Filter Controls */}
      <div className="controls">
        <input
          type="text"
          placeholder={isMobile ? "🔍 Search..." : `🔍 Search ${activeTab}...`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="search-input"
        />
        {(activeTab === "payments" || activeTab === "withdraws") && (
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="filter-select">
            <option value="all">{isMobile ? "All" : "All Status"}</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        )}
      </div>

      {/* Main Content */}
      <main className="dashboard-content">
        {loading ? (
          <div className="loader">
            <div className="loading-spinner"></div>
            Loading {activeTab}...
          </div>
        ) : (
          <>
            {renderContent()}
            
            {/* Pagination */}
            {totalPages > 1 && (
              <div className="pagination">
                <button
                  disabled={page === 1}
                  onClick={() => setPage(prev => prev - 1)}
                  className="pagination-btn"
                >
                  {isMobile ? '⬅' : '⬅ Prev'}
                </button>
                <span className="page-info">
                  {isMobile ? `${page}/${totalPages}` : `Page ${page} of ${totalPages}`}
                </span>
                <button
                  disabled={page === totalPages}
                  onClick={() => setPage(prev => prev + 1)}
                  className="pagination-btn"
                >
                  {isMobile ? '➡' : 'Next ➡'}
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default AdminPanel;