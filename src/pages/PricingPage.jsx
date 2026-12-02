import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCart } from '../context/CartContext';
import Lightbox from '../components/Lightbox';

const CATEGORIES = [
  { key: 'basic', label: 'Basic', icon: 'fa-solid fa-star' },
  { key: 'standard', label: 'Standard', icon: 'fa-solid fa-fire' },
  { key: 'premium', label: 'Premium', icon: 'fa-solid fa-crown' },
  { key: 'templates', label: 'Templates / PSD', icon: 'fa-solid fa-file-export' },
  { key: 'bundles', label: 'Bundles', icon: 'fa-solid fa-box-open' },
];

const SORT_OPTIONS = [
  { key: 'default', label: 'Default Order' },
  { key: 'price_asc', label: 'Price: Low to High' },
  { key: 'price_desc', label: 'Price: High to Low' },
];

export default function PricingPage() {
  const [products, setProducts] = useState([]);
  const [note, setNote] = useState(
    'Note: Source files are not included unless purchasing a PSD template. Designs are not editable.'
  );
  const [loading, setLoading] = useState(true);
  const [zoomedImg, setZoomedImg] = useState(null);
  const [addedId, setAddedId] = useState(null);

  // Applied filter & sort state
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [sortBy, setSortBy] = useState('default');

  // Filter modal state
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [draftCategories, setDraftCategories] = useState([]);

  // Sort modal state
  const [sortModalOpen, setSortModalOpen] = useState(false);
  const [draftSortBy, setDraftSortBy] = useState('default');

  const { addToCart } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    const loadPricing = async () => {
      setLoading(true);
      const [{ data: prods }, { data: ann }] = await Promise.all([
        supabase
          .from('products')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('site_content')
          .select('value')
          .eq('key', 'announcement')
          .single(),
      ]);

      setProducts(prods || []);
      if (ann?.value?.enabled && ann?.value?.text) {
        setNote(ann.value.text);
      }
      setLoading(false);
    };
    loadPricing();
  }, []);

  const openFilterModal = () => {
    setDraftCategories(selectedCategories);
    setFilterModalOpen(true);
  };

  const toggleDraftCategory = (key) => {
    setDraftCategories((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const applyFilterModal = () => {
    setSelectedCategories(draftCategories);
    setFilterModalOpen(false);
  };

  const openSortModal = () => {
    setDraftSortBy(sortBy);
    setSortModalOpen(true);
  };

  const applySortModal = () => {
    setSortBy(draftSortBy);
    setSortModalOpen(false);
  };

  const removeCategoryChip = (key) => {
    setSelectedCategories((prev) => prev.filter((item) => item !== key));
  };

  const clearAllFilters = () => {
    setSelectedCategories([]);
    setSortBy('default');
  };

  const filteredProducts =
    selectedCategories.length === 0
      ? products
      : products.filter((p) => selectedCategories.includes(p.category));

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortBy === 'price_asc') return Number(a.price) - Number(b.price);
    if (sortBy === 'price_desc') return Number(b.price) - Number(a.price);
    return 0;
  });

  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.key === sortBy)?.label || 'Default Order';

  const handleAdd = (product) => {
    addToCart(product);
    setAddedId(product.id);
    setTimeout(() => setAddedId(null), 1200);
  };

  return (
    <>
      <section className="page-title-banner">
        <div className="container">
          <h1>Pricing & Bundles</h1>
          <p>Explore our individual designs and cost-saving packages.</p>
        </div>
      </section>

      <section className="shop-section">
        <div className="container">
          <div className="pricing-toolbar">
            <div className="pricing-toolbar-meta">
              Showing <strong>{sortedProducts.length}</strong> of{' '}
              <strong>{products.length}</strong> design services
            </div>

            <div className="pricing-toolbar-actions">
              <button
                type="button"
                className="btn-small"
                style={
                  selectedCategories.length > 0
                    ? { backgroundColor: 'var(--accent-color)' }
                    : undefined
                }
                onClick={openFilterModal}
              >
                <i className="fa-solid fa-filter"></i> Filter
                {selectedCategories.length > 0 && ` (${selectedCategories.length})`}
              </button>

              <button
                type="button"
                className="btn-small"
                style={
                  sortBy !== 'default'
                    ? { backgroundColor: 'var(--accent-color)' }
                    : undefined
                }
                onClick={openSortModal}
              >
                <i className="fa-solid fa-arrow-up-wide-short"></i> Sort:{' '}
                {sortBy === 'default'
                  ? 'Default'
                  : sortBy === 'price_asc'
                  ? 'Low → High'
                  : 'High → Low'}
              </button>

              {(selectedCategories.length > 0 || sortBy !== 'default') && (
                <button
                  type="button"
                  className="btn-small"
                  style={{ backgroundColor: '#6b7280' }}
                  onClick={clearAllFilters}
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {(selectedCategories.length > 0 || sortBy !== 'default') && (
            <div className="filter-chips">
              {selectedCategories.map((catKey) => {
                const cat = CATEGORIES.find((c) => c.key === catKey);
                return (
                  <span key={catKey} className="filter-chip">
                    {cat?.label || catKey}
                    <button
                      type="button"
                      onClick={() => removeCategoryChip(catKey)}
                      aria-label={`Remove ${cat?.label || catKey}`}
                    >
                      <i className="fa-solid fa-xmark"></i>
                    </button>
                  </span>
                );
              })}

              {sortBy !== 'default' && (
                <span className="filter-chip">
                  {activeSortLabel}
                  <button
                    type="button"
                    onClick={() => setSortBy('default')}
                    aria-label="Reset sort"
                  >
                    <i className="fa-solid fa-xmark"></i>
                  </button>
                </span>
              )}
            </div>
          )}

          {note && (
            <p className="pricing-note">
              <i className="fa-solid fa-circle-info"></i> {note}
            </p>
          )}

          {loading ? (
            <p>Loading services...</p>
          ) : sortedProducts.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
              <p style={{ color: '#666', marginBottom: '15px' }}>
                No designs match the selected categories.
              </p>
              <button type="button" className="btn-small" onClick={clearAllFilters}>
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {sortedProducts.map((product) => (
                <div key={product.id} className="product-card">
                  <span
                    className={`product-badge ${
                      product.category === 'bundles' ? 'bundle-badge' : ''
                    }`}
                  >
                    {product.badge_text}
                  </span>

                  <div
                    className="product-img-wrapper"
                    onClick={() =>
                      product.image_url && setZoomedImg(product.image_url)
                    }
                  >
                    {product.image_url ? (
                      <img src={product.image_url} alt={product.title} />
                    ) : (
                      <div style={{ color: '#9ca3af', textAlign: 'center', padding: '20px' }}>
                        <i className="fa-solid fa-image" style={{ fontSize: '2.5rem' }}></i>
                        <div style={{ fontSize: '0.8rem', marginTop: '6px' }}>
                          Preview Coming Soon
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="product-info">
                    <h4>{product.title}</h4>
                    <p className="product-desc">{product.description}</p>
                    <div className="product-bottom">
                      <span className="product-price">
                        ₱{Number(product.price).toLocaleString()}
                      </span>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn-small"
                          onClick={() => handleAdd(product)}
                          style={
                            addedId === product.id
                              ? { backgroundColor: '#16a34a' }
                              : undefined
                          }
                        >
                          <i className="fa-solid fa-cart-plus"></i>{' '}
                          {addedId === product.id ? 'Added!' : 'Add'}
                        </button>
                        <button
                          type="button"
                          className="btn-small"
                          style={{ backgroundColor: 'var(--accent-color)' }}
                          onClick={() => {
                            addToCart(product);
                            navigate('/cart');
                          }}
                        >
                          Order
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Locked Filter Modal */}
      {filterModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <div>
                <h2 style={{ fontSize: '1.9rem', margin: 0 }}>Filter by Category</h2>
                <p style={{ fontSize: '0.82rem', color: '#d4d4d8', margin: 0 }}>
                  Select one or more categories (leave unchecked for all)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilterModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#fff',
                  fontSize: '1.4rem',
                  cursor: 'pointer',
                }}
                aria-label="Close filter modal"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="modal-body">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: '12px',
                  gap: '8px',
                }}
              >
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => setDraftCategories(CATEGORIES.map((c) => c.key))}
                >
                  Select All
                </button>
                <button
                  type="button"
                  className="btn-small"
                  style={{ backgroundColor: '#6b7280' }}
                  onClick={() => setDraftCategories([])}
                >
                  Clear Selection
                </button>
              </div>

              <div className="filter-option-list">
                {CATEGORIES.map((cat) => {
                  const count = products.filter((p) => p.category === cat.key).length;
                  const checked = draftCategories.includes(cat.key);
                  return (
                    <label
                      key={cat.key}
                      className={`filter-option-row ${checked ? 'selected' : ''}`}
                    >
                      <span className="filter-option-left">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDraftCategory(cat.key)}
                        />
                        <i className={cat.icon} style={{ width: '18px' }}></i>
                        <span>{cat.label}</span>
                      </span>
                      <span className="count">{count}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div
              className="modal-footer"
              style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: '10px' }}
            >
              <button
                type="button"
                className="btn secondary"
                onClick={() => setFilterModalOpen(false)}
              >
                Cancel
              </button>
              <button type="button" className="btn" onClick={applyFilterModal}>
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Locked Sort Modal */}
      {sortModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <div>
                <h2 style={{ fontSize: '1.9rem', margin: 0 }}>Sort Designs</h2>
                <p style={{ fontSize: '0.82rem', color: '#d4d4d8', margin: 0 }}>
                  Choose how to order pricing items
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSortModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#fff',
                  fontSize: '1.4rem',
                  cursor: 'pointer',
                }}
                aria-label="Close sort modal"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="modal-body">
              <div className="filter-option-list">
                {SORT_OPTIONS.map((opt) => {
                  const selected = draftSortBy === opt.key;
                  return (
                    <label
                      key={opt.key}
                      className={`filter-option-row ${selected ? 'selected' : ''}`}
                    >
                      <span className="filter-option-left">
                        <input
                          type="radio"
                          name="pricing_sort"
                          checked={selected}
                          onChange={() => setDraftSortBy(opt.key)}
                        />
                        <span>{opt.label}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div
              className="modal-footer"
              style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: '10px' }}
            >
              <button
                type="button"
                className="btn secondary"
                onClick={() => setSortModalOpen(false)}
              >
                Cancel
              </button>
              <button type="button" className="btn" onClick={applySortModal}>
                Apply Sort
              </button>
            </div>
          </div>
        </div>
      )}

      <Lightbox imageUrl={zoomedImg} onClose={() => setZoomedImg(null)} />
    </>
  );
}