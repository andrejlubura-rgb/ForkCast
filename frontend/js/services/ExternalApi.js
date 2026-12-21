/*
 * ForkCast external API wrapper (App.services.external) for TheMealDB endpoints.
 */
(function (window) {
    'use strict';

    var App = window.App = window.App || {};
    App.services = App.services || {};

    App.services.external = {
        // GET /external/meals/search: searches by q, category, area or ingredient.
        search: function (params) {
            return App.api.get('/external/meals/search', params);
        },
        // GET /external/meals/random: one random TheMealDB meal.
        random: function () {
            return App.api.get('/external/meals/random');
        },
        // GET /external/meals/{id}: one TheMealDB meal with ingredients.
        get: function (id) {
            return App.api.get('/external/meals/' + encodeURIComponent(id));
        }
    };
})(window);
