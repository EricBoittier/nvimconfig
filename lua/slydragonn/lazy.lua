local lazypath = vim.fn.stdpath("data") .. "/lazy/lazy.nvim"
if not (vim.uv or vim.loop).fs_stat(lazypath) then
	vim.fn.system({
		"git",
		"clone",
		"--filter=blob:none",
		"https://github.com/folke/lazy.nvim.git",
		"--branch=stable", -- latest stable release
		lazypath,
	})
end
vim.opt.rtp:prepend(lazypath)

require("lazy").setup({ { import = "slydragonn.plugins" }, { import = "slydragonn.plugins.lsp" }, {
  "martinsgmx/nvim-oc-companion",
  dependencies = { "nvim-lua/plenary.nvim" },
  -- Default refresh key <leader>oR shadows Octo's "resume draft review".
  opts = { keymaps = { refresh = "F" } },
  -- Deferred: the plugin's own plugin/ loader calls setup({}) after lazy's
  -- config, which would reset these opts.
  config = function(_, opts)
    vim.schedule(function()
      require("oc-companion").setup(opts)
      -- setup() deletes the keys its first run set, which takes lazy's stub
      -- for Octo's <leader>oR with it; put it back (:Octo lazy-loads octo).
      vim.keymap.set("n", "<leader>oR", "<cmd>Octo review resume<cr>", { desc = "GitHub: resume draft review" })
    end)
  end,
}, }, {
	checker = {
		enabled = true,
		notify = false,
	},
	change_detection = {
		notify = false,
	},
})

-- load the copilot plugin when neovim is opened
