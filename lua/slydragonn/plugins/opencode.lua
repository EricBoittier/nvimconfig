-- nickjvandyke/opencode.nvim: talks to a running `opencode` server and injects
-- editor context (@this, @buffer, @diagnostics, @quickfix).
-- Tracks main (OpenCode v2 API); the running background service is v2.x.
local OPENCODE_CMD = "opencode"
local OPENCODE_TERM = { win = { position = "right", width = 0.4 } }

return {
	"nickjvandyke/opencode.nvim",
	dependencies = { "folke/snacks.nvim" },
	config = function()
		---@type opencode.Opts
		vim.g.opencode_opts = {
			-- ask()/select() auto-start opencode in the same snacks terminal that
			-- <leader>ac toggles, so there's only ever one opencode window.
			server = {
				start = function() require("snacks.terminal").open(OPENCODE_CMD, OPENCODE_TERM) end,
			},
		}
		-- @diff: uncommitted changes (staged + unstaged) of the current repo.
		require("opencode.config").opts.contexts["@diff"] = function()
			local out = vim.fn.system({ "git", "diff", "HEAD" })
			if vim.v.shell_error ~= 0 or out == "" then return nil end
			return "```diff\n" .. out .. "```"
		end
	end,
	-- Upstream suggests <C-a>/<C-x>, which would shadow Vim's increment/decrement,
	-- so these live under <leader>a instead.
	keys = {
		{ "<leader>a", nil, desc = "OpenCode" },
		{ "<leader>ac", function() require("snacks.terminal").toggle(OPENCODE_CMD, OPENCODE_TERM) end, desc = "OpenCode: toggle" },
		{ "<leader>ag", function() require("opencode").ask("@diff: ") end, desc = "OpenCode: ask about uncommitted @diff" },
		{ "<leader>aa", function() require("opencode").ask("@this: ") end, mode = { "n", "x" }, desc = "OpenCode: ask about @this" },
		{ "<leader>ab", function() require("opencode").ask("@buffer: ") end, mode = { "n", "x" }, desc = "OpenCode: ask about @buffer" },
		{ "<leader>aq", function() require("opencode").ask("@quickfix: ") end, mode = "n", desc = "OpenCode: ask about @quickfix" },
		{ "<leader>as", function() require("opencode").select() end, mode = { "n", "x" }, desc = "OpenCode: select prompt/action" },
		-- Runs ~/.config/opencode/commands/review.md (reviewer agent) on uncommitted changes.
		{ "<leader>aR", function() require("opencode").command("review") end, desc = "OpenCode: /review uncommitted changes" },
		-- Short aliases. <leader>oc waits for timeoutlen since it's a prefix of <leader>ocr.
		{ "<leader>oc", function() require("snacks.terminal").toggle(OPENCODE_CMD, OPENCODE_TERM) end, desc = "OpenCode: toggle" },
		{ "<leader>ocr", function() require("opencode").command("review") end, desc = "OpenCode: /review uncommitted changes" },
		{ "go", function() return require("opencode").operator("@this") end, mode = { "n", "x" }, expr = true, desc = "Send range to OpenCode" },
		{ "goo", function() return require("opencode").operator("@this") .. "_" end, expr = true, desc = "Send line to OpenCode" },
	},
}
