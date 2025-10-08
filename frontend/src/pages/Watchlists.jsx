// src/pages/Watchlists.jsx
import { useEffect, useState } from "react";
import api from "../api";
import {
  Box, Button, Card, CardContent, CardHeader,
  Dialog, DialogActions, DialogContent, DialogTitle,
  TextField, List, ListItem, ListItemText, Typography,
  Avatar, IconButton, Menu, MenuItem, Tooltip
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import ShowChartIcon from "@mui/icons-material/ShowChart";
import WorkspacesIcon from "@mui/icons-material/Workspaces";
import TickerPill from "../components/TickerPill.jsx"; // <- IMPORT NECESARIO

const LIST_ICONS = [
  { k: "star", label: "Star", icon: <StarBorderIcon /> },
  { k: "chart", label: "Chart", icon: <ShowChartIcon /> },
  { k: "lab", label: "Candidates", icon: <WorkspacesIcon /> },
];

export default function Watchlists() {
  const [lists, setLists] = useState([]);
  const [openNew, setOpenNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [edit, setEdit] = useState(null);      // {id, name}
  const [iconEdit, setIconEdit] = useState(null); // {id}
  const [errorMsg, setErrorMsg] = useState("");
  const [anchorEls, setAnchorEls] = useState({});
  const [addTickerFor, setAddTickerFor] = useState(null);
  const [newTicker, setNewTicker] = useState("");

  const load = async () => {
    setErrorMsg("");
    try {
      const { data } = await api.get("/api/watchlists");
      const withIcons = data.map(x => ({ ...x, iconKey: x.iconKey || "chart" }));
      setLists(withIcons);
    } catch (e) {
      setErrorMsg(e?.response?.data?.error || e.message);
    }
  };

  useEffect(() => { load(); }, []);

  const createList = async () => {
    if (!newName.trim()) return;
    try {
      const { data } = await api.post("/api/watchlists", { name: newName.trim() });
      setOpenNew(false);
      setNewName("");
      setLists(prev => [{ ...data, iconKey: "chart" }, ...prev]);
    } catch (e) {
      setErrorMsg(e?.response?.data?.error || e.message);
    }
  };

  const saveRename = async () => {
    if (!edit?.name?.trim()) return setEdit(null);
    try {
      const { data } = await api.patch(`/api/watchlists/${edit.id}`, { name: edit.name.trim() });
      setLists(prev => prev.map(x => x.id === data.id ? { ...x, name: data.name } : x));
      setEdit(null);
    } catch (e) {
      setErrorMsg(e?.response?.data?.error || e.message);
    }
  };

  const removeList = async (id) => {
    if (!confirm("¿Eliminar lista?")) return;
    try {
      await api.delete(`/api/watchlists/${id}`);
      setLists(prev => prev.filter(x => x.id !== id));
    } catch (e) {
      setErrorMsg(e?.response?.data?.error || e.message);
    }
  };

  const setListIcon = (id, iconKey) => {
    setLists(prev => prev.map(x => x.id === id ? { ...x, iconKey } : x));
    setIconEdit(null);
  };

  const addTicker = async () => {
    const ticker = newTicker.toUpperCase().trim();
    if (!ticker || !addTickerFor) return;
    try {
      const { data } = await api.post(`/api/watchlists/${addTickerFor}/items`, { ticker });
      setLists(prev => prev.map(x =>
        x.id === addTickerFor ? { ...x, items: [ ...(x.items || []), data ] } : x
      ));
      setNewTicker("");
      setAddTickerFor(null);
    } catch (e) {
      setErrorMsg(e?.response?.data?.error || e.message);
    }
  };

  const iconOf = (k) => LIST_ICONS.find(i => i.k === k)?.icon || <ShowChartIcon />;

  return (
    <Box sx={{ maxWidth: 960, m: "0 auto" }}>
      <Card>
        <CardHeader
          title="Watchlists"
          action={
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpenNew(true)}>
              Nueva lista
            </Button>
          }
        />
        <CardContent>
          {errorMsg && <Typography color="error" sx={{ mb: 1 }}>{errorMsg}</Typography>}
          {lists.length === 0 && <Typography>No hay listas todavía.</Typography>}

          <List sx={{ mt: 1 }}>
            {lists.map((w) => (
              <ListItem
                key={w.id}
                alignItems="flex-start"
                divider
                secondaryAction={
                  <>
                    <Tooltip title="Icono">
                      <IconButton onClick={() => setIconEdit({ id: w.id })} size="small" sx={{ mr: .5 }}>
                        {iconOf(w.iconKey)}
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Editar nombre">
                      <IconButton onClick={() => setEdit({ id: w.id, name: w.name })} size="small" sx={{ mr: .5 }}>
                        <EditIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Eliminar lista">
                      <IconButton onClick={() => removeList(w.id)} size="small">
                        <DeleteIcon />
                      </IconButton>
                    </Tooltip>
                  </>
                }
              >
                <Avatar sx={{ mr: 2 }}>{w.name?.[0]?.toUpperCase() || "W"}</Avatar>
                <ListItemText
                  primary={w.name}
                  secondary={
                    <Box sx={{ mt: .5 }}>
                      <Button
                        size="small"
                        onClick={(e) =>
                          setAnchorEls((prev) => ({ ...prev, [w.id]: e.currentTarget }))
                        }
                        endIcon={<MoreVertIcon />}
                      >
                        {w.items?.length || 0} tickers
                      </Button>{" "}
                      <Button size="small" variant="outlined" onClick={() => setAddTickerFor(w.id)}>
                        Añadir ticker
                      </Button>

                      {/* 🔹 Render tickers con TickerPill */}
                      <Box sx={{ mt: 1, display: "flex", flexWrap: "wrap", gap: 1 }}>
                        {(w.items || []).map((it) => (
                          <TickerPill
                            key={it.id}
                            item={it}
                            lists={lists}
                            currentListId={w.id}
                            onMoved={() => load()} // recarga al mover/eliminar
                          />
                        ))}
                      </Box>
                    </Box>
                  }
                />
                <Menu
                  anchorEl={anchorEls[w.id] || null}
                  open={Boolean(anchorEls[w.id])}
                  onClose={() => setAnchorEls((prev) => ({ ...prev, [w.id]: null }))}
                >
                  <MenuItem onClick={() => setEdit({ id: w.id, name: w.name })}>Renombrar</MenuItem>
                  <MenuItem onClick={() => removeList(w.id)}>Eliminar</MenuItem>
                </Menu>
              </ListItem>
            ))}
          </List>
        </CardContent>
      </Card>

      {/* Nueva lista */}
      <Dialog open={openNew} onClose={() => setOpenNew(false)}>
        <DialogTitle>Nueva watchlist</DialogTitle>
        <DialogContent>
          <TextField fullWidth autoFocus label="Nombre"
                     value={newName} onChange={(e) => setNewName(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenNew(false)}>Cancelar</Button>
          <Button onClick={createList} variant="contained">Crear</Button>
        </DialogActions>
      </Dialog>

      {/* Renombrar */}
      <Dialog open={Boolean(edit)} onClose={() => setEdit(null)}>
        <DialogTitle>Renombrar lista</DialogTitle>
        <DialogContent>
          <TextField fullWidth autoFocus
                     value={edit?.name || ""}
                     onChange={(e) => setEdit((s) => ({ ...s, name: e.target.value }))} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEdit(null)}>Cancelar</Button>
          <Button onClick={saveRename} variant="contained">Guardar</Button>
        </DialogActions>
      </Dialog>

      {/* Elegir icono */}
      <Dialog open={Boolean(iconEdit)} onClose={() => setIconEdit(null)}>
        <DialogTitle>Elegir icono</DialogTitle>
        <DialogContent sx={{ display: "flex", gap: 1 }}>
          {LIST_ICONS.map((opt) => (
            <IconButton key={opt.k} onClick={() => setListIcon(iconEdit.id, opt.k)}>
              {opt.icon}
            </IconButton>
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIconEdit(null)}>Cerrar</Button>
        </DialogActions>
      </Dialog>

      {/* Añadir ticker (siempre MAYÚSCULAS) */}
      <Dialog open={Boolean(addTickerFor)} onClose={() => setAddTickerFor(null)}>
        <DialogTitle>Añadir ticker</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus fullWidth label="Ticker" placeholder="MSFT"
            value={newTicker}
            onChange={(e) => setNewTicker(e.target.value.toUpperCase())}
            inputProps={{ style: { textTransform: "uppercase" } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddTickerFor(null)}>Cancelar</Button>
          <Button onClick={addTicker} variant="contained">Añadir</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}