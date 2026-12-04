import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "./index.css";
import Home from "./pages/Home";
import Campanhas from "./pages/Campanhas";
import Usuarios from "./pages/Usuarios";
import Login from "./pages/Login";
import DefinirSenha from "./pages/DefinirSenha";
import { AuthProvider } from "./lib/auth";
import Logs from "./pages/Logs";
import Indicadores from "./pages/Indicadores";
import ConfigTemplates from "./pages/ConfigTemplates";
import ConfigListas from "./pages/ConfigListas";
import { Protegido, SomenteAdmin, SomenteAdminGeral, SomenteCampanhas } from "./components/rotas";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/definir-senha" element={<DefinirSenha />} />
          <Route
            path="/"
            element={
              <Protegido>
                <Home />
              </Protegido>
            }
          />
          <Route
            path="/campanhas"
            element={
              <Protegido>
                <SomenteCampanhas>
                  <Campanhas />
                </SomenteCampanhas>
              </Protegido>
            }
          />
          <Route
            path="/campanhas/configuracoes"
            element={
              <Protegido>
                <SomenteAdmin>
                  <ConfigTemplates />
                </SomenteAdmin>
              </Protegido>
            }
          />
          <Route
            path="/campanhas/configuracoes/listas"
            element={
              <Protegido>
                <SomenteAdmin>
                  <ConfigListas />
                </SomenteAdmin>
              </Protegido>
            }
          />
          <Route
            path="/indicadores"
            element={
              <Protegido>
                <SomenteAdmin>
                  <Indicadores />
                </SomenteAdmin>
              </Protegido>
            }
          />
          <Route
            path="/usuarios"
            element={
              <Protegido>
                <SomenteAdmin>
                  <Usuarios />
                </SomenteAdmin>
              </Protegido>
            }
          />
          <Route
            path="/usuarios/logs"
            element={
              <Protegido>
                <SomenteAdminGeral>
                  <Logs />
                </SomenteAdminGeral>
              </Protegido>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
