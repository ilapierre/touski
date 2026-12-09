# Pont entre les aliments et les recettes

## Problème

Un utilisateur ouvre une recette et ne sait pas ce qu'il a déjà dans son frigo ni ce qui lui manque.

## Ce que j'ai trouvé

- **Recettes** : les ingrédients sont du JSON libre dans `recipes.ingredients`, `[{"name": "Olive Oil", "measure": "1 tbs"}]`. Ils viennent de MealDB (anglais, génériques) ou de Gemini (langue de la demande).
- **Aliments** : `foods` contient des produits Open Food Facts : marques, noms de toutes sortes de langues (`Rôti de poulet aux pommes`, `Sorini, passion, assorted milk chocolate`).
- **Frigo** : `groups_foods` relie les groupes de l'utilisateur à ces produits.
- **`recipes_foods`** existe (recipe_id, food_id, quantity, unity) mais n'est utilisée nulle part et est vide.
- La base locale (`touski.db`) a 30 recettes et 0 aliment : il faut lancer le scraper pour avoir des aliments.

Le vrai problème : un ingrédient de recette est **générique** (« Chicken »), un aliment est un **produit précis** (« Organic Chicken Drumsticks » de telle marque). Il n'existe aucune clé commune.

## Options considérées

| Option | Avantages | Défauts |
|---|---|---|
| **A. Remplir `recipes_foods`** à l'import (ingrédient → `food_id`) | Lien explicite, requêtes SQL simples | Un ingrédient générique ne correspond pas à un produit précis ; des milliers de produits par ingrédient ; il faut rejouer le calcul à chaque ajout d'aliment ; migration + backfill |
| **B. Rapprochement à la lecture** : comparer les ingrédients d'une recette au frigo de l'utilisateur | Aucun schéma ni migration ; toujours à jour avec le frigo ; marche pour les recettes MealDB et IA | Qualité limitée par le texte (langue, vocabulaire) |
| **C. Demander à l'IA de rapprocher** | Gère les langues et les synonymes | Coût, lenteur, abonnement requis, non déterministe |

**Choix : B**, la plus simple et la seule qui marche sans toucher aux données. `recipes_foods` reste inutilisée.

## Ce qui est implémenté

### Backend

- `services/pantry_service.py` (≈ 50 lignes)
  - `words(texte)` : mots en minuscules, sans accents, pluriels simples retirés (`tomatoes` → `tomato`, `olives` → `olive`).
  - `fridge_foods(session, user_id)` : aliments des groupes de l'utilisateur, **sans les périmés** (`expires_at` passé).
  - `match_ingredients(ingredients, foods)` : pour chaque ingrédient, le nom de l'aliment du frigo qui le couvre, sinon `None`.
- `GET /recipes/{id}/pantry` (connecté) renvoie `{"matches": ["Chicken breast", null, ...]}`, aligné sur `recipe.ingredients`. Il renvoie 404 si la recette n'existe pas.

### Règle de rapprochement

Un aliment couvre un ingrédient si **tous les mots de l'ingrédient** sont dans **le nom de l'aliment**. S'il y en a plusieurs, on garde le nom le plus court (le plus « pur »).

- `Olive Oil` couvre `Extra virgin olive oil`.
- `Chicken Legs` ne couvre pas `Chicken breast`.
- `Rice` ne couvre pas `Licorice` (comparaison par mots entiers).

### Interface

`RecipeModal` appelle l'endpoint quand l'utilisateur est connecté et que la recette a un `id`. L'aperçu IA, sans `id`, ne l'appelle pas. Chaque ingrédient a un point vert plein (dans le frigo, avec une infobulle « Dans ton frigo : … ») ou un anneau gris (manquant). Un résumé « 5 / 16 dans ton frigo » s'affiche sous le titre.

## Décisions et mesures

- **Descriptions ignorées.** J'ai d'abord cherché aussi dans `description` (`generic_name`). Sur 59 674 produits du dump Open Food Facts contre les 195 ingrédients distincts des 30 recettes : 174 ingrédients trouvés avec les descriptions, 164 sans. Les 10 de moins étaient des faux positifs (`Black Pepper` → « Soup », `Chilli Powder` → « Mini Onion Bhajis », parce que la description d'une soupe cite le poivre). Précision privilégiée.
- **Périmés ignorés.** Un aliment périmé ne compte pas comme disponible.
- **Frigo de tous les groupes de l'utilisateur**, comme `GET /frigo`.
- **Pas de quantités.** Les mesures MealDB sont du texte libre (`5 thinly sliced`, `450 grams Boneless skin`), non comparables sans un vrai parseur. On sait « j'en ai », pas « j'en ai assez ».
- **Aucune migration.** Aucun changement de schéma.

## Limites connues

1. **Langue.** Une recette en français (IA) contre des produits en anglais, ou l'inverse, ne se rapproche pas (`blancs de poulet`, `cheddar râpé` restent manquants).
2. **Pluriels irréguliers.** `Bay Leaf` ne trouve pas `Bay Leaves`. Pas de vrai lemmatiseur.
3. **Synonymes et variantes.** `Chilli`/`Chili`, `Tomatos` (faute dans MealDB), `Passata` contre « tomatoes ».
4. **Faux positifs restants.** `Chicken` couvre « Chicken flavour crisps » s'il est le nom le plus court. Rare, pas éliminé.
5. **Ingrédients de base** (sel, eau, poivre) comptés comme manquants si l'utilisateur ne les a pas scannés.
6. Le comptage porte sur tout le catalogue : avec un vrai frigo de quelques dizaines d'aliments, le taux de « trouvés » sera bien plus bas. Les 164/195 mesurent la précision, pas ce que verra l'utilisateur.

## Tests

`tests/test_pantry.py` (7 tests, `cd src && ../.venv/bin/python -m pytest ../tests`) :

- normalisation des mots (accents, pluriels) ;
- un ingrédient est couvert seulement si tous ses mots sont dans le nom ;
- pas de correspondance sur un mot partiel (`Rice` / `Licorice`) ;
- le nom le plus court gagne ;
- les descriptions sont ignorées ;
- l'endpoint utilise le frigo de l'utilisateur seulement : l'aliment d'un autre groupe et le périmé ne comptent pas ;
- 404 sur une recette inconnue.

Vérification dans le navigateur : points et résumé affichés dans le pop-up avec des correspondances simulées. L'appel réel renvoie bien un tableau de `null` pour le frigo vide de ton compte de test.

## « Qu'est-ce que je peux faire avec mon frigo ? »

Deux réponses complémentaires, construites sur le même rapprochement.

### 1. Sans IA : « Ce que je peux faire » (page Recettes)

- `GET /recipes/makeable?limit=24` (connecté) : les recettes dont au moins un ingrédient est couvert, triées par **part d'ingrédients couverts** puis par nombre couvert. Chaque recette porte `have` et `total`.
- Un bouton « Ce que je peux faire » sur la page Recettes affiche ce classement. Les cartes montrent un badge `9 / 12`. La recherche et la pagination sont masquées dans ce mode (le classement est déjà limité à 24).
- La route est déclarée **avant** `GET /recipes/{recipe_id}`, sinon « makeable » serait lu comme un id (422).
- Le calcul se fait en Python sur toutes les recettes : correct pour quelques milliers de recettes. `words()` est mise en cache (`lru_cache`) pour ne pas retokeniser les mêmes noms à chaque recette. Au-delà, il faudrait précalculer.
- Les recettes sans ingrédient ou sans aucun ingrédient couvert sont exclues : pas de liste de recettes « impossibles ».

### 2. Avec l'IA : le frigo est envoyé à Gemini

- `POST /recipes/genai` passe maintenant `ingredients=` à `generate_recipe` : les noms des aliments non périmés du frigo, 50 au maximum (`MAX_FRIDGE_ITEMS`) et tronqués à 60 caractères. Le prompt système demandait déjà de privilégier les ingrédients disponibles ; il recevait jusqu'ici « none provided ».
- Les restrictions sont toujours transmises.
- Une demande comme « qu'est-ce que je peux faire avec mon frigo ? » produit donc **une recette** qui s'appuie sur le frigo. Le bouton Régénérer en propose une autre.

Choix et limites :

- **Une seule recette**, pas une liste d'idées : l'interface et le format JSON de l'IA sont faits pour une recette. Plusieurs idées demanderaient de changer le prompt, le parseur et le pop-up.
- Le frigo part **à chaque** génération, même pour « tacos au bœuf » : l'IA tendra à utiliser ce que tu as. C'est le comportement voulu par le prompt, mais on peut le rendre conditionnel.
- Les noms OFF sont bruités (marques, langues) ; l'IA s'en sort, mais un nettoyage (ou la catégorie OFF) améliorerait la qualité.
- Pas de détection d'intention : le texte libre n'est pas analysé.

### Tests ajoutés

`/recipes/makeable` : classement par couverture, exclusion des recettes non couvertes ou sans ingrédients, `limit` ; `/recipes/genai` : l'IA reçoit les aliments du frigo de l'utilisateur et ni les périmés ni ceux d'un autre groupe (10 tests au total).

## Pistes pour la suite

- **Liste de courses** : ajouter en un clic les ingrédients manquants.
- **Badge sur toutes les cartes**, pas seulement dans « Ce que je peux faire » (appel groupé).
- **Plusieurs idées de l'IA** pour une demande de type « que cuisiner ? ».
- **Table canonique d'ingrédients** (ingrédients + synonymes + langues, reliée aux aliments par catégorie OFF) : seule solution propre au problème de langue et de synonymes ; gros chantier, et c'est là que `recipes_foods` aurait un sens.
- **Ingrédients de base** : liste « toujours disponibles » (eau, sel, poivre).
