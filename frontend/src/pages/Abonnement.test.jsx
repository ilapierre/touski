import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import Abonnement from "./Abonnement";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router";

describe("Composant abonnement", () => {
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

})