export default function Lightbox({ imageUrl, onClose }) {
  if (!imageUrl) return null;

  return (
    <div className="lightbox-overlay">
      <button
        type="button"
        className="lightbox-close-btn"
        onClick={onClose}
        aria-label="Close image preview"
      >
        <i className="fa-solid fa-xmark"></i>
      </button>

      <img
        src={imageUrl}
        alt="Zoomed preview"
        className="lightbox-img"
      />
    </div>
  );
}