-- Linters that are not language servers
return {
	"mfussenegger/nvim-lint",
	event = { "BufReadPost", "BufWritePost", "BufNewFile" },
	config = function()
		local lint = require("lint")
		lint.linters_by_ft = { markdown = { "markdownlint" } }
		lint.linters.markdownlint.args = { "--disable", "MD013", "--stdin" } -- no line length limit

		local function run()
			lint.try_lint()
			if vim.fn.expand("%:p"):find("/.github/workflows/", 1, true) then
				lint.try_lint("actionlint")
			end
		end
		vim.api.nvim_create_autocmd({ "BufReadPost", "BufWritePost", "InsertLeave" }, {
			group = vim.api.nvim_create_augroup("UserLint", {}),
			callback = run,
		})
		vim.schedule(run) -- once the filetype of the first buffer is known
	end,
}
