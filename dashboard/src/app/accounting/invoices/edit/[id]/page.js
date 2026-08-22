"use client";

import { useState, useEffect } from 'react';
import AdminLayout from '@/components/AdminLayout';
import { useRouter, useParams } from 'next/navigation';
import Select from 'react-select';
import CurrencySelector, { getCurrencySymbol } from '@/components/CurrencySelector';

export default function EditInvoicePage() {
  const router = useRouter();
  const { id } = useParams();
  
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  
  const [form, setForm] = useState({
    client_id: "",
    issue_date: "",
    due_date: "",
    currency: "INR",
    payment_mode: "Bank Transfer",
    discount_amount: 0,
    notes: "",
    terms: "",
    status: "draft",
    invoice_number: ""
  });

  const [items, setItems] = useState([]);
  const [defaultTaxRate, setDefaultTaxRate] = useState(0);

  useEffect(() => {
    const fetchClientsAndInvoice = async () => {
      try {
        setLoading(true);
        // Fetch clients & settings
        const [clientsRes, settingsRes] = await Promise.all([
          fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/clients?limit=1000&status=active`, { credentials: "include" }),
          fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/settings`, { credentials: "include" })
        ]);

        const clientsData = await clientsRes.json();
        const settingsData = await settingsRes.json();
        
        if (settingsData.success && settingsData.settings) {
          setDefaultTaxRate(parseFloat(settingsData.settings.invoice_default_tax_rate) || 0);
        }
        if (clientsData.success) {
          const formatted = clientsData.clients.map(c => ({
            value: c.id,
            label: `${c.company_name ? c.company_name + ' - ' : ''}${c.full_name}`
          }));
          setClients(formatted);
        }

        // Fetch invoice
        const invRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices/${id}`, {
          credentials: "include"
        });
        const invData = await invRes.json();
        if (invData.success) {
          const inv = invData.invoice;


          setForm({
            client_id: inv.client_id,
            issue_date: inv.issue_date ? new Date(inv.issue_date).toISOString().split('T')[0] : "",
            due_date: inv.due_date ? new Date(inv.due_date).toISOString().split('T')[0] : "",
            currency: inv.currency,
            payment_mode: inv.payment_mode || "Bank Transfer",
            discount_amount: inv.discount_amount || 0,
            notes: inv.notes || "",
            terms: inv.terms || "",
            status: inv.status,
            invoice_number: inv.invoice_number
          });
          
          setItems(inv.items.map(item => ({
            id: item.id,
            description: item.description,
            quantity: item.quantity,
            unit_price: item.unit_price,
            tax_rate: item.tax_rate
          })));
        } else {
          setError(invData.message || "Failed to load invoice");
        }
      } catch (err) {
        console.error(err);
        setError("Unable to connect to server");
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchClientsAndInvoice();
  }, [id]);

  const handleFormChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...items];
    newItems[index][field] = value;
    setItems(newItems);
  };

  const addItem = () => {
    setItems(prev => [...prev, { id: Date.now(), description: "", quantity: 1, unit_price: 0, tax_rate: defaultTaxRate }]);
  };

  const removeItem = (index) => {
    if (items.length > 1) {
      setItems(prev => prev.filter((_, i) => i !== index));
    }
  };

  const calculateTotals = () => {
    let subtotal = 0;
    let taxTotal = 0;
    
    items.forEach(item => {
      const lineTotal = (item.quantity || 0) * (item.unit_price || 0);
      const lineTax = (lineTotal * (item.tax_rate || 0)) / 100;
      subtotal += lineTotal;
      taxTotal += lineTax;
    });

    const discount = parseFloat(form.discount_amount) || 0;
    const exactGrandTotal = subtotal - discount + taxTotal;
    const grandTotal = Math.round(exactGrandTotal);
    const roundOff = grandTotal - exactGrandTotal;

    return { subtotal, taxTotal, discount, grandTotal, roundOff };
  };

  const totals = calculateTotals();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.client_id) {
      setError("Please select a client");
      return;
    }
    
    setSaving(true);
    setError("");

    const payload = {
      ...form,
      status: form.status || "Draft",
      items: items.map(item => ({
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        tax_rate: item.tax_rate
      }))
    };

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/invoices/${id}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      
      if (res.ok && data.success) {
        router.push(`/accounting/invoices/${id}`);
      } else {
        setError(data.message || "Failed to update invoice");
      }
    } catch (err) {
      setError("Unable to connect to server");
    } finally {
      setSaving(false);
    }
  };

  const customSelectStyles = {
    control: (base) => ({
      ...base,
      backgroundColor: 'var(--bg-color)',
      borderColor: 'var(--border-color)',
      minHeight: '40px',
      fontSize: '14px'
    })
  };

  if (loading) {
    return (
      <AdminLayout title="Edit Invoice">
        <div style={{ padding: "40px", textAlign: "center", color: "var(--text-muted)", fontSize: "14px" }}>
          <div style={{ width: "36px", height: "36px", border: "3px solid rgba(77,68,197,0.2)", borderTop: "3px solid var(--primary-color)", borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto 16px" }} />
          Loading invoice data...
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title={`Edit Invoice ${form.invoice_number}`}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
        <div>
          <h2 style={{ margin: "0 0 6px 0", fontSize: "22px" }}>Edit Invoice {form.invoice_number}</h2>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>Update details for your draft invoice.</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => router.push(`/accounting/invoices/${id}`)}>
          Cancel
        </button>
      </div>

      {error && (
        <div style={{ padding: "12px 16px", backgroundColor: "var(--danger-light)", color: "var(--danger-color)", borderRadius: "8px", marginBottom: "20px", fontSize: "14px" }}>
          {error}
        </div>
      )}


        <form onSubmit={handleSubmit}>
          <div className="card" style={{ marginBottom: "20px" }}>
            <h4 style={{ margin: "0 0 16px", fontSize: "16px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>Invoice Details</h4>
            
            <div style={{ display: "flex", gap: "20px", flexWrap: "wrap", marginBottom: "16px" }}>
              <div style={{ flex: "1 1 300px" }}>
                <label style={{ display: "block", marginBottom: "6px", fontSize: "13px", fontWeight: "600" }}>Select Client <span style={{ color: "var(--danger-color)" }}>*</span></label>
                <Select 
                  options={clients}
                  value={clients.find(c => c.value === form.client_id) || null}
                  onChange={(opt) => handleFormChange('client_id', opt ? opt.value : '')}
                  styles={customSelectStyles}
                  placeholder="Select a client..."
                  isClearable
                />
              </div>
              
              <div style={{ flex: "1 1 150px" }}>
                <label style={{ display: "block", marginBottom: "6px", fontSize: "13px", fontWeight: "600" }}>Currency</label>
                <CurrencySelector name="currency" value={form.currency} onChange={e => handleFormChange('currency', e.target.value)} />
              </div>
            </div>

            <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 200px" }}>
                <label style={{ display: "block", marginBottom: "6px", fontSize: "13px", fontWeight: "600" }}>Issue Date <span style={{ color: "var(--danger-color)" }}>*</span></label>
                <input type="date" className="form-input" value={form.issue_date} onChange={e => handleFormChange('issue_date', e.target.value)} required />
              </div>
              
              <div style={{ flex: "1 1 200px" }}>
                <label style={{ display: "block", marginBottom: "6px", fontSize: "13px", fontWeight: "600" }}>Due Date <span style={{ color: "var(--danger-color)" }}>*</span></label>
                <input type="date" className="form-input" value={form.due_date} onChange={e => handleFormChange('due_date', e.target.value)} required />
              </div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: "20px" }}>
            <h4 style={{ margin: "0 0 16px", fontSize: "16px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>Line Items</h4>
            
            <div className="table-responsive" style={{ overflow: "visible" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "16px" }}>
                <thead>
                  <tr>
                    <th style={{ padding: "8px", textAlign: "left", fontSize: "13px", color: "var(--text-muted)" }}>Description</th>
                    <th style={{ padding: "8px", width: "100px", textAlign: "right", fontSize: "13px", color: "var(--text-muted)" }}>Qty</th>
                    <th style={{ padding: "8px", width: "150px", textAlign: "right", fontSize: "13px", color: "var(--text-muted)" }}>Price</th>
                    {/* <th style={{ padding: "8px", width: "120px", textAlign: "right", fontSize: "13px", color: "var(--text-muted)" }}>Tax Rate (%)</th> */}
                    <th style={{ padding: "8px", width: "150px", textAlign: "right", fontSize: "13px", color: "var(--text-muted)" }}>Total</th>
                    <th style={{ padding: "8px", width: "50px" }}></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                      <td style={{ padding: "8px" }}>
                        <input type="text" className="form-input" value={item.description} onChange={e => handleItemChange(index, 'description', e.target.value)} placeholder="Item description" required />
                      </td>
                      <td style={{ padding: "8px" }}>
                        <input type="number" step="0.01" min="0" className="form-input" style={{ textAlign: "right" }} value={item.quantity} onChange={e => handleItemChange(index, 'quantity', e.target.value)} required />
                      </td>
                      <td style={{ padding: "8px" }}>
                        <input type="number" step="0.01" min="0" className="form-input" style={{ textAlign: "right" }} value={item.unit_price} onChange={e => handleItemChange(index, 'unit_price', e.target.value)} required />
                      </td>
                      {/* <td style={{ padding: "8px" }}>
                        <input type="number" step="0.01" min="0" className="form-input" style={{ textAlign: "right" }} value={item.tax_rate} onChange={e => handleItemChange(index, 'tax_rate', e.target.value)} />
                      </td> */}
                      <td style={{ padding: "8px", textAlign: "right", verticalAlign: "middle" }}>
                        {((item.quantity || 0) * (item.unit_price || 0)).toFixed(2)}
                      </td>
                      <td style={{ padding: "8px", textAlign: "center" }}>
                        <button type="button" onClick={() => removeItem(index)} style={{ background: "none", border: "none", color: "var(--danger-color)", cursor: items.length > 1 ? "pointer" : "not-allowed", opacity: items.length > 1 ? 1 : 0.5 }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            <button type="button" className="btn btn-secondary" onClick={addItem} style={{ fontSize: "13px", padding: "8px 16px" }}>
              + Add Line Item
            </button>
          </div>

          <div style={{ display: "flex", gap: "20px", flexWrap: "wrap", alignItems: "flex-start" }}>
            <div className="card" style={{ flex: "1 1 400px" }}>
              <h4 style={{ margin: "0 0 16px", fontSize: "16px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>Notes & Terms</h4>
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "6px", fontSize: "13px", fontWeight: "600" }}>Client Notes</label>
                <textarea className="form-input" rows="3" value={form.notes} onChange={e => handleFormChange('notes', e.target.value)} placeholder="Notes visible to the client..."></textarea>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "6px", fontSize: "13px", fontWeight: "600" }}>Terms & Conditions</label>
                <textarea className="form-input" rows="3" value={form.terms} onChange={e => handleFormChange('terms', e.target.value)} placeholder="Terms and conditions..."></textarea>
              </div>
            </div>

            <div className="card" style={{ flex: "1 1 300px" }}>
              <h4 style={{ margin: "0 0 16px", fontSize: "16px", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>Summary</h4>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px", fontSize: "14px" }}>
                <span style={{ color: "var(--text-muted)" }}>Subtotal</span>
                <span>{getCurrencySymbol(form.currency)} {totals.subtotal.toFixed(2)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px", alignItems: "center" }}>
                <span style={{ color: "var(--text-muted)", fontSize: "14px" }}>Discount</span>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ fontSize: "14px" }}>{getCurrencySymbol(form.currency)}</span>
                  <input type="number" step="0.01" min="0" className="form-input" style={{ width: "80px", textAlign: "right", padding: "4px 8px" }} value={form.discount_amount} onChange={e => handleFormChange('discount_amount', e.target.value)} />
                </div>
              </div>
              {/* Tax Total (Hidden for now as not GST registered)
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "10px", fontSize: "14px" }}>
              <span style={{ color: "var(--text-muted)" }}>Tax Total</span>
              <span>{getCurrencySymbol(form.currency)} {totals.taxTotal.toFixed(2)}</span>
            </div> */}
              {totals.roundOff !== 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "16px", fontSize: "14px" }}>
                  <span style={{ color: "var(--text-muted)" }}>Round Off</span>
                  <span>{getCurrencySymbol(form.currency)} {totals.roundOff > 0 ? "+" : ""}{totals.roundOff.toFixed(2)}</span>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "16px", borderTop: "2px solid var(--border-color)", fontSize: "18px", fontWeight: "700", color: "var(--primary-color)" }}>
                <span>Grand Total</span>
                <span>{getCurrencySymbol(form.currency)} {totals.grandTotal.toFixed(2)}</span>
              </div>
              
              <div style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid var(--border-color)" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "13px", fontWeight: "600" }}>Invoice Status</label>
                <select className="form-input" name="status" value={form.status} onChange={e => handleFormChange('status', e.target.value)} style={{ width: "100%", padding: "8px", marginBottom: "16px" }}>
                  <option value="Draft">Draft</option>
                  <option value="Sent">Sent</option>
                  <option value="Partially Paid">Partially Paid</option>
                  <option value="Paid">Paid</option>
                  <option value="Overdue">Overdue</option>
                  <option value="Cancelled">Cancelled</option>
                  <option value="Void">Void</option>
                </select>

                <label style={{ display: "block", marginBottom: "8px", fontSize: "13px", fontWeight: "600" }}>Payment Mode</label>
                <select className="form-input" name="payment_mode" value={form.payment_mode} onChange={e => handleFormChange('payment_mode', e.target.value)} style={{ width: "100%", padding: "8px" }}>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Debit Card">Debit Card</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "24px" }}>
            <button type="button" className="btn btn-secondary" onClick={() => router.push(`/accounting/invoices/${id}`)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving} onClick={handleSubmit}>
              {saving ? "Saving..." : "Save Invoice"}
            </button>
          </div>
        </form>
    </AdminLayout>
  );
}
