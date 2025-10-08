import { BrowserRouter, Routes, Route } from "react-router-dom";
import AppLayout from "./layout/AppLayout.jsx";
import Watchlists from "./pages/Watchlists.jsx";
import ChartPage from "./pages/Chart.jsx";
import StrategyBuilder from "./pages/StrategyBuilder";
import Backtesting from "./pages/Backtesting";

function Dashboard() { return <div>Dashboard</div>; }

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/watchlists" element={<Watchlists />} />
          <Route path="/chart" element={<ChartPage />} />
          <Route path="/strategies/new" element={<StrategyBuilder />} />
          <Route path="/backtesting" element={<Backtesting />} />
        </Routes>
      </AppLayout>
    </BrowserRouter>
  );
}