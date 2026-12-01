// Front-end simples servido pela própria API, no endereço /app.
// Como o front e a API ficam no MESMO endereço, o navegador não precisa de CORS.
import { Router } from "express";
import { html, css, js } from "./arquivos.js";

const router = Router();

router.get("/", (req, res) => res.type("html").send(html));
router.get("/style.css", (req, res) => res.type("css").send(css));
router.get("/app.js", (req, res) => res.type("application/javascript").send(js));

export default router;
