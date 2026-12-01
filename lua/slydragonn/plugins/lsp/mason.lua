return {
	"williamboman/mason.nvim",
	dependencies = {
		"williamboman/mason-lspconfig.nvim",
		"WhoIsSethDaniel/mason-tool-installer.nvim",
	},
	config = function()
		require("mason").setup()

		require("mason-lspconfig").setup({
			automatic_enable = false,
			ensure_installed = {
				"cssls",
				"eslint",
				"html",
				"jsonls",
				"lua_ls",
				"ts_ls",
				"pyright",
				"tailwindcss",
				"bashls",
				"clangd",
				"marksman",
				"neocmake",
				"ruff",
				"rust_analyzer",
				"taplo",
				"yamlls",
			},
		})

		require("mason-tool-installer").setup({
			ensure_installed = {
				"prettier",
				"stylua", -- lua formatter
				"isort", -- python formatter
				"black", -- python formatter
				"pylint",
				"eslint_d",
				"shellcheck", -- run by bashls
				"actionlint", -- run by nvim-lint, as markdownlint
				"markdownlint",
			},
		})
	end,
}
