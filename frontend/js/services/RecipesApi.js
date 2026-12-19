/*
 * ForkCast recipes API wrapper (App.services.recipes), including ingredients.
 */
(function (window) {
    'use strict';

    var App = window.App = window.App || {};
    App.services = App.services || {};

    App.services.recipes = {
        // GET /recipes: searchable, paged list of recipes.
        list: function (params) {
            return App.api.get('/recipes', params);
        },
        // GET /recipes/{id}: one recipe with its ingredients.
        get: function (id) {
            return App.api.get('/recipes/' + encodeURIComponent(id));
        },
        // POST /recipes: creates a recipe.
        create: function (data) {
            return App.api.post('/recipes', data);
        },
        // PUT /recipes/{id}: updates a recipe.
        update: function (id, data) {
            return App.api.put('/recipes/' + encodeURIComponent(id), data);
        },
        // DELETE /recipes/{id}: deletes a recipe.
        remove: function (id) {
            return App.api.del('/recipes/' + encodeURIComponent(id));
        },
        // POST /recipes/import/{externalId}: imports a TheMealDB meal.
        import: function (externalId) {
            return App.api.post('/recipes/import/' + encodeURIComponent(externalId), null);
        },
        // GET /recipes/{id}/ingredients: ingredients of a recipe.
        listIngredients: function (recipeId) {
            return App.api.get('/recipes/' + encodeURIComponent(recipeId) + '/ingredients');
        },
        // POST /recipes/{id}/ingredients: adds an ingredient to a recipe.
        createIngredient: function (recipeId, data) {
            return App.api.post('/recipes/' + encodeURIComponent(recipeId) + '/ingredients', data);
        },
        // PUT /ingredients/{id}: updates an ingredient.
        updateIngredient: function (id, data) {
            return App.api.put('/ingredients/' + encodeURIComponent(id), data);
        },
        // DELETE /ingredients/{id}: deletes an ingredient.
        removeIngredient: function (id) {
            return App.api.del('/ingredients/' + encodeURIComponent(id));
        }
    };
})(window);
