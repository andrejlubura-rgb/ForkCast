/*
 * ForkCast categories API wrapper (App.services.categories).
 */
(function (window) {
    'use strict';

    var App = window.App = window.App || {};
    App.services = App.services || {};

    App.services.categories = {
        // GET /categories: all categories.
        list: function () {
            return App.api.get('/categories');
        },
        // GET /categories/{id}: one category.
        get: function (id) {
            return App.api.get('/categories/' + encodeURIComponent(id));
        },
        // POST /categories: creates a category.
        create: function (data) {
            return App.api.post('/categories', data);
        },
        // PUT /categories/{id}: updates a category.
        update: function (id, data) {
            return App.api.put('/categories/' + encodeURIComponent(id), data);
        },
        // DELETE /categories/{id}: deletes a category.
        remove: function (id) {
            return App.api.del('/categories/' + encodeURIComponent(id));
        }
    };
})(window);
