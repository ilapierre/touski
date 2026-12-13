import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom";
import { MemoryRouter, Routes, Route } from "react-router";
import FoodForm from "./FoodForm";

// Réponse type d'un fetch : { ok, json }
const reponse = (corps, ok = true) => ({ ok, json: async () => corps });

// Simule le serveur sur les routes réelles du backend (méthode + URL).
// (FoodForm relance /api/auth/moi à chaque changement du nom : on répond donc
// selon la route plutôt qu'avec une suite de mockResolvedValueOnce.)
const simulerServeur = (routes = {}) => {
    globalThis.fetch = vi.fn(async (url, options = {}) => {
        const cle = `${options.method || "GET"} ${url}`;
        if (routes[cle]) return routes[cle](options);
        if (cle === "GET /api/auth/moi") return reponse({ email: "admin@test.com" });
        return reponse({});
    });
};

const appelsVers = (methode, url) =>
    globalThis.fetch.mock.calls.filter(
        ([u, options]) => u === url && (options?.method || "GET") === methode
    );

// Les <label> du composant ne sont pas liés aux <input> : on cible par le name
const champ = (name) => document.querySelector(`input[name="${name}"]`);

const remplir = (valeurs) =>
    Object.entries(valeurs).forEach(([name, value]) =>
        fireEvent.change(champ(name), { target: { value } })
    );

const enregistrer = () =>
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

const afficher = (chemin = "/ajouter") =>
    render(
        <MemoryRouter initialEntries={[chemin]}>
            <Routes>
                <Route path="/ajouter" element={<FoodForm />} />
                <Route path="/modifier/:alimentId" element={<FoodForm />} />
                <Route path="/" element={<h1>Page d'accueil</h1>} />
            </Routes>
        </MemoryRouter>
    );

describe("Composant FoodForm - parcours fonctionnels", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        localStorage.setItem("token", "test-token");
        simulerServeur();
        globalThis.URL.createObjectURL = vi.fn(() => "blob:apercu");
    });

    afterEach(() => {
        cleanup();
    });

    // Parcours 1 : ajout d'un aliment avec une image
    // (POST /api/foods/addFood, puis POST /api/foods/{id}/image)
    it("ajoute un aliment avec une image", async () => {
        simulerServeur({
            "POST /api/foods/addFood": () =>
                reponse({
                    message: "Aliment créé avec succès !",
                    data: { id: 42, name: "Banane" },
                }),
            "POST /api/foods/42/image": () =>
                reponse({ id: 42, name: "Banane", image_url: "/static/images/foods/banane.png" }),
        });
        afficher();

        const fichier = new File(["contenu"], "banane.png", { type: "image/png" });
        fireEvent.change(champ("food_image"), { target: { files: [fichier] } });
        await waitFor(() => {
            expect(document.querySelector("img")).toHaveAttribute("src", "blob:apercu");
        });

        remplir({ nom: "Banane", calories: "105", gras: "0", proteines: "1", glucides: "27" });
        enregistrer();

        expect(await screen.findByText('Aliment "Banane" ajouté avec succès !')).toBeInTheDocument();

        // l'aliment est créé en JSON avec les clés attendues par le backend
        const [, optionsAjout] = appelsVers("POST", "/api/foods/addFood")[0];
        expect(optionsAjout.headers).toEqual({
            "Content-Type": "application/json",
            Authorization: "Bearer test-token",
        });
        expect(JSON.parse(optionsAjout.body)).toEqual({
            name: "Banane",
            calories: 105,
            fat: 0,
            proteines: 1,
            carbohydrates: 27,
        });

        // puis l'image est envoyée sur l'aliment créé, en multipart
        const [, optionsImage] = appelsVers("POST", "/api/foods/42/image")[0];
        expect(optionsImage.headers).toEqual({ Authorization: "Bearer test-token" });
        expect(optionsImage.body).toBeInstanceOf(FormData);
        expect(optionsImage.body.get("image").name).toBe("banane.png");
    });

    // Parcours 2 : erreurs de validation, correction, puis ajout réussi
    it("affiche les erreurs de validation puis accepte le formulaire corrigé", async () => {
        simulerServeur({
            "POST /api/foods/addFood": () =>
                reponse({
                    message: "Aliment créé avec succès !",
                    data: { id: 1, name: "Banane" },
                }),
        });
        afficher();

        remplir({ nom: "Banane", calories: "52.5", gras: "-5" });
        enregistrer();

        expect(
            await screen.findByText("Veuillez entrer un nombre entier de calories valide !")
        ).toBeInTheDocument();
        expect(
            screen.getByText("Veuillez entrer une quantité entière de gras valide !")
        ).toBeInTheDocument();
        expect(appelsVers("POST", "/api/foods/addFood")).toHaveLength(0);

        remplir({ calories: "52", gras: "0" });
        enregistrer();

        expect(await screen.findByText('Aliment "Banane" ajouté avec succès !')).toBeInTheDocument();
        expect(
            screen.queryByText("Veuillez entrer un nombre entier de calories valide !")
        ).not.toBeInTheDocument();
        expect(appelsVers("POST", "/api/foods/addFood")).toHaveLength(1);
    });

    // Parcours 3 : modification d'un aliment existant (PUT /api/foods/{id})
    it("modifie un aliment existant", async () => {
        localStorage.setItem(
            "aliments",
            JSON.stringify([
                { id: "1", nom: "Pomme", calories: "52", gras: "0", proteines: "0", glucides: "14" },
            ])
        );
        simulerServeur({
            "PUT /api/foods/1": () =>
                reponse({
                    message: "Aliment 1 mis à jour avec succès !",
                    data: { id: 1, name: "Pomme Modifiée" },
                }),
        });
        afficher("/modifier/1");

        // le formulaire est pré-rempli avec l'aliment existant
        expect(screen.getByRole("heading", { name: "Modifier l'aliment" })).toBeInTheDocument();
        expect(champ("nom")).toHaveValue("Pomme");
        expect(champ("calories")).toHaveValue("52");

        remplir({ nom: "Pomme Modifiée", calories: "60" });
        enregistrer();

        expect(
            await screen.findByText('Aliment "Pomme Modifiée" modifié avec succès !')
        ).toBeInTheDocument();

        const [, options] = appelsVers("PUT", "/api/foods/1")[0];
        expect(options.headers).toEqual({
            "Content-Type": "application/json",
            Authorization: "Bearer test-token",
        });
        expect(JSON.parse(options.body)).toMatchObject({
            id: "1",
            nom: "Pomme Modifiée",
            calories: "60",
        });
        expect(appelsVers("POST", "/api/foods/addFood")).toHaveLength(0);
    });
});
