# routes/watchlists.py
from flask import Blueprint, request, jsonify
from models.watchlist import db, Watchlist, WatchlistItem

watchlists_bp = Blueprint("watchlists_bp", __name__, url_prefix="/api/watchlists")

# -------- LISTAS --------
@watchlists_bp.get("")
def list_watchlists():
    wl = Watchlist.query.order_by(Watchlist.created_at.desc()).all()
    data = []
    for w in wl:
        data.append({
            "id": w.id,
            "name": w.name,
            "items": [{"id": it.id, "ticker": it.ticker, "note": it.note} for it in w.items]
        })
    return jsonify(data)

@watchlists_bp.post("")
def create_watchlist():
    payload = request.get_json(force=True) or {}
    name = (payload.get("name") or "").strip()
    if not name:
        return jsonify({"error": "name requerido"}), 400
    if Watchlist.query.filter_by(name=name).first():
        return jsonify({"error": "ya existe una lista con ese nombre"}), 409
    w = Watchlist(name=name)
    db.session.add(w)
    db.session.commit()
    return jsonify({"id": w.id, "name": w.name, "items": []}), 201

@watchlists_bp.patch("/<int:watchlist_id>")
def rename_watchlist(watchlist_id):
    w = Watchlist.query.get_or_404(watchlist_id)
    payload = request.get_json(force=True) or {}
    new_name = (payload.get("name") or "").strip()
    if not new_name:
        return jsonify({"error": "name requerido"}), 400
    if Watchlist.query.filter(Watchlist.id != w.id, Watchlist.name == new_name).first():
        return jsonify({"error": "ya existe una lista con ese nombre"}), 409
    w.name = new_name
    db.session.commit()
    return jsonify({"id": w.id, "name": w.name})

@watchlists_bp.delete("/<int:watchlist_id>")
def delete_watchlist(watchlist_id):
    w = Watchlist.query.get_or_404(watchlist_id)
    db.session.delete(w)
    db.session.commit()
    return jsonify({"ok": True})

# -------- ITEMS (TICKERS) --------
@watchlists_bp.post("/<int:watchlist_id>/items")
def add_item_to_watchlist(watchlist_id):
    w = Watchlist.query.get_or_404(watchlist_id)
    payload = request.get_json(force=True) or {}
    ticker = (payload.get("ticker") or "").upper().strip()  # SIEMPRE MAYÚSCULAS
    note = (payload.get("note") or "").strip() or None
    if not ticker:
        return jsonify({"error": "ticker requerido"}), 400
    if WatchlistItem.query.filter_by(watchlist_id=w.id, ticker=ticker).first():
        return jsonify({"error": "ticker ya existe en la lista"}), 409
    it = WatchlistItem(watchlist_id=w.id, ticker=ticker, note=note)
    db.session.add(it)
    db.session.commit()
    return jsonify({"id": it.id, "ticker": it.ticker, "note": it.note}), 201

@watchlists_bp.delete("/<int:watchlist_id>/items/<int:item_id>")
def delete_item_from_watchlist(watchlist_id, item_id):
    it = WatchlistItem.query.filter_by(id=item_id, watchlist_id=watchlist_id).first_or_404()
    db.session.delete(it)
    db.session.commit()
    return jsonify({"ok": True})

@watchlists_bp.patch("/<int:watchlist_id>/items/<int:item_id>/move")
def move_item_between_watchlists(watchlist_id, item_id):
    payload = request.get_json(force=True) or {}
    target_id = payload.get("target_watchlist_id")
    if not target_id:
        return jsonify({"error": "target_watchlist_id requerido"}), 400

    it = WatchlistItem.query.filter_by(id=item_id, watchlist_id=watchlist_id).first_or_404()
    target = Watchlist.query.get_or_404(int(target_id))

    # evitar duplicado en destino
    if WatchlistItem.query.filter_by(watchlist_id=target.id, ticker=it.ticker).first():
        return jsonify({"error": f"ya existe {it.ticker} en la lista destino"}), 409

    it.watchlist_id = target.id
    db.session.commit()
    return jsonify({"ok": True, "item_id": it.id, "new_watchlist_id": target.id})