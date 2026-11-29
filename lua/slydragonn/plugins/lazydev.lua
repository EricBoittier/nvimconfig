-- Teaches lua_ls the Neovim API (vim.api, vim.fn, vim.uv, plugin modules)
return {
	"folke/lazydev.nvim",
	ft = "lua",
	opts = {
		library = {
			-- load luv types when the `vim.uv` word is found
			{ path = "${3rd}/luv/library", words = { "vim%.uv" } },
		},
	},
}
