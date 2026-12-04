
import { useState } from "react";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import Leads from "../../pages/Leads";
import SalesTeam from "../../pages/SalesTeam";
import ImportLeads from "../../pages/ImportLeads";



function DashboardLayout({ user, onLogout }) {
  const [activePage, setActivePage] = useState("Leads");
  const isImportPage = activePage === "Import Leads";

  const renderPage = () => {
    switch (activePage) {
      case "Leads":
        return <Leads />;

      case "Import Leads":
        return <ImportLeads user={user} />;

        case "Sales Team":
        return <SalesTeam />;

      default:
        return null;
    }
  };

  return (
    <div className={`min-h-screen flex bg-[#F3F0E7] ${isImportPage ? "max-md:flex-col max-md:[&>aside]:w-full max-md:[&>aside]:min-h-0" : ""}`}>
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
      />

      <div className={`flex-1 min-w-0 flex flex-col ${isImportPage ? "max-md:[&>header]:overflow-x-auto" : ""}`}>
        <Navbar
          activePage={activePage}
          user={user}
          onLogout={onLogout}
        />

        <main className={isImportPage ? "flex-1 p-4 md:p-6" : "flex-1 p-6"}>
          {renderPage()}
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
