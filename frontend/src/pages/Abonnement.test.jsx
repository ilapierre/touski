import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import Abonnement from "./Abonnement";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router";

describe("Composant abonnement", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        globalThis.fetch = vi.fn();
    });

    it("affiche du formulaire d'achat", async () => {
        const userEmail = "owner@test.com";
        localStorage.setItem("token", "test-token");
        localStorage.setItem("activeGroupId", "1");

        fetch
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ premium : false})
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ email: userEmail})
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => [{ id: 1, email: userEmail, role: "owner"}],
            });

        render(
            <MemoryRouter>
                <Abonnement />
            </MemoryRouter>
        );

        const bouton = await screen.findByText("Acheter maintenant");
        fireEvent.click(bouton);

        expect(screen.getByText("Achat")).toBeInTheDocument();
        expect(screen.getByLabelText("Numéro de carte *")).toBeInTheDocument();
        expect(screen.getByPlaceholderText("1111 2222 3333 4444")).toBeInTheDocument();
        expect(screen.getByLabelText("Expiration *")).toBeInTheDocument();
        expect(screen.getByPlaceholderText("MM/AA")).toBeInTheDocument();
        expect(screen.getByLabelText("CVV *")).toBeInTheDocument();
        expect(screen.getByPlaceholderText("123")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Acheter"})).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Annuler"})).toBeInTheDocument();
    });
    
    it("fonctionnement du bouton annuler", async () => {
        const userEmail = "owner@test.com";
        localStorage.setItem("token", "test-token");
        localStorage.setItem("activeGroupId", "1");

        fetch
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ premium: false}),
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ email: userEmail}),
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => [{ id: 1, email: userEmail, role: "owner"}],
            });

        render(
            <MemoryRouter>
                <Abonnement />
            </MemoryRouter>
        );

        const btnPlan = await screen.findByText("Acheter maintenant");
        fireEvent.click(btnPlan);

        expect(screen.getByText("Achat")).toBeInTheDocument();

        const btnAnnuler = screen.getByRole("button", { name: "Annuler"});
        fireEvent.click(btnAnnuler);

        expect(screen.queryByText("Achat")).not.toBeInTheDocument();
    });

    it("valide bouton d'achat et l'apparition des éléments", async () => {
        const userEmail = "owner@test.com";
        localStorage.setItem("token", "test-token");
        localStorage.setItem("activeGroupId", "1");

        const endsAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
        
        fetch
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ premium : true, ends_at: endsAt})
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ email: userEmail}),
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => [{ id: 1, email: userEmail, role: "owner" }],
            });

        render(
            <MemoryRouter>
                <Abonnement />
            </MemoryRouter>
        );

        expect(await screen.findByText("Plan Actif")).toBeInTheDocument();
        expect(screen.getByText(/Expire le :/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Annuler l'abonnement"})).toBeInTheDocument();
    });

    // Affichage de la page d'abonnement en tant que non connecté, propriétaire et membre

    // La page d'abonnement lorsque la personne n'est pas connecter.
    it("affiche la page d'abonnement et les deux plans", () => {
        render(
            <MemoryRouter>
                <Abonnement/>
            </MemoryRouter>
        );

        expect(screen.getByText("Abonnement")).toBeInTheDocument();
        expect(screen.getByText("Gratuit")).toBeInTheDocument();
        expect(screen.getByText("IA par Groupe")).toBeInTheDocument();
        expect(screen.getByText("Connectez-vous ou inscrivez-vous pour abonner votre groupe.")).toBeInTheDocument();
    });

    // La page d'abonnement lors que la personne est propriétaire
    it("affiche la page d'abonnement en tant propriétaire", async () => {
        const userEmail = "owner@test.com";
        localStorage.setItem("token", "test-token");
        localStorage.setItem("activeGroupId", "1");

        fetch
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ premium: false }),
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ email: userEmail}),
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => [{ id: 1, email: userEmail, role: "owner"}],
            });

        render(
            <MemoryRouter>
                <Abonnement />
            </MemoryRouter>
        );

        expect(await screen.findByText("Abonnement")).toBeInTheDocument();
        expect(screen.getByText("Gratuit")).toBeInTheDocument();
        expect(screen.getByText("IA par Groupe")).toBeInTheDocument();
        expect(screen.getByText("Acheter maintenant")).toBeInTheDocument();
    });

    // La page d'abonnement lors que la personne est membre
    it("afficher la page d'abonnement en tant membre", async () => {
        const userEmail = "membre@test.com";
        localStorage.setItem("token", "test-token");
        localStorage.setItem("activeGroupId", "1");

        fetch
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ premium : false })
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ email: userEmail})
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => [
                    { id: 1, email: userEmail, role: "standard"},
                    { id: 2, email : "owner@test.com", role: "owner"}
                ],
            });

        render(
            <MemoryRouter>
                <Abonnement />
            </MemoryRouter>
        );

        expect(await screen.findByText("Abonnement")).toBeInTheDocument();
        expect(screen.getByText("Gratuit")).toBeInTheDocument();
        expect(screen.getByText("IA par Groupe")).toBeInTheDocument();
        expect(screen.getByText("Réservé au propriétaire du groupe")).toBeInTheDocument();
    });

    // Vérification des détails de la carte de crédit

    // Numéro de carte
    it("valide un numéro de carte", async () => {
        const userEmail = "owner@test.com";
        localStorage.setItem("token", "test-token");
        localStorage.setItem("activeGroupId", "1");

        const endsAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

        fetch
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ premium: false }) 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ email: userEmail }) 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => [{ id: 1, email: userEmail, role: "owner" }] 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ ends_at: endsAt })
            });

        render(
            <MemoryRouter>
                <Abonnement />
            </MemoryRouter>
        );

        fireEvent.click(await screen.findByText("Acheter maintenant"));
        fireEvent.change(screen.getByLabelText("Numéro de carte *"), { target: { value: "1111222233334444" } });
        fireEvent.change(screen.getByLabelText("Expiration *"), { target: { value: "12/29" } });
        fireEvent.change(screen.getByLabelText("CVV *"), { target: { value: "123" } });
        fireEvent.click(screen.getByRole("button", { name: "Acheter" }));

        expect(await screen.findByText("Plan Actif")).toBeInTheDocument();
        expect(screen.queryByText("Entrer un numéro de carte valide.")).not.toBeInTheDocument();
    });

    // Date d'expiration
    it("valide la date d'expiration", async () => {
        const userEmail = "owner@test.com";
        localStorage.setItem("token", "test-token");
        localStorage.setItem("activeGroupId", "1");
        const endsAt = new Date("2028-12-07").toISOString();

        fetch
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ premium: false }) 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ email: userEmail }) 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => [{ id: 1, email: userEmail, role: "owner" }] 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ ends_at: endsAt }) 
         });

        render(
            <MemoryRouter>
                <Abonnement />
            </MemoryRouter>
        );

        fireEvent.click(await screen.findByText("Acheter maintenant"));
        fireEvent.change(screen.getByLabelText("Numéro de carte *"), { target: { value: "1111 2222 3333 4444" } });
        fireEvent.change(screen.getByLabelText("Expiration *"), { target: { value: "12/29" } });
        fireEvent.change(screen.getByLabelText("CVV *"), { target: { value: "123" } });
        fireEvent.click(screen.getByRole("button", { name: "Acheter" }));

        expect(await screen.findByText("Plan Actif")).toBeInTheDocument();
        expect(screen.queryByText("Cette carte est expirée.")).not.toBeInTheDocument();
    });

    // CVV
    it("valide du CVV", async () => {
        const userEmail = "owner@test.com";
        localStorage.setItem("token", "test-token");
        localStorage.setItem("activeGroupId", "1");
        const endsAt = new Date("2028-12-07").toISOString();

        fetch
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ premium: false }) 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ email: userEmail }) 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => [{ id: 1, email: userEmail, role: "owner" }] 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ ends_at: endsAt }) 
            });

        render(
            <MemoryRouter>
                <Abonnement />
            </MemoryRouter>
        );

        fireEvent.click(await screen.findByText("Acheter maintenant"));
        fireEvent.change(screen.getByLabelText("Numéro de carte *"), { target: { value: "1111 2222 3333 4444" } });
        fireEvent.change(screen.getByLabelText("Expiration *"), { target: { value: "12/29" } });
        fireEvent.change(screen.getByLabelText("CVV *"), { target: { value: "123" } });
        fireEvent.click(screen.getByRole("button", { name: "Acheter" }));

        expect(await screen.findByText("Plan Actif")).toBeInTheDocument();
        expect(screen.queryByText("Erreur de code de sécurité")).not.toBeInTheDocument();
    });

    // Bouton d'annuler d'abonnement
    it("valide d'annulation de l'abonnement", async () => {
        const userEmail = "owner@test.com";
        localStorage.setItem("token", "test-token");
        localStorage.setItem("activeGroupId", "1");

        fetch
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ premium: true }) 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({ email: userEmail }) 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => [{ id: 1, email: userEmail, role: "owner" }] 
            })
            .mockResolvedValueOnce({ 
                ok: true, 
                json: async () => ({}) 
            });

        render(
            <MemoryRouter>
                <Abonnement />
            </MemoryRouter>);

        fireEvent.click(await screen.findByRole("button", { name: "Annuler l'abonnement" }));
        fireEvent.click(screen.getByRole("button", { name: "Oui, annuler" }));

        expect(await screen.findByText("Acheter maintenant")).toBeInTheDocument();
    });

    // Fin du composant abonnement
})