package server

import (
	"github.com/go-keel/keel-admin/internal/core/perm"
	"github.com/go-keel/keel-admin/internal/core/sys"
	"github.com/go-keel/keel-admin/internal/core/sys/service"
	"github.com/go-keel/keel/middleware/sentinel"
)

// Module is everything one business module hands the kernel, in one value: its permission declarations, its HTTP
// services and its error mappings. The business area builds it in internal/service/module.go from dependencies
// di.go constructed by hand; nothing is discovered by reflection or registered implicitly.
type Module struct {
	// Groups names the module's feature-module groups ({Domain, Module}); the business domains themselves go in
	// Business.Domains, so no module owns a domain another module shares.
	Groups    []perm.Group
	Perms     []perm.Permission
	Bindings  perm.Bindings
	Resources []perm.ResourceDef
	// HTTP lists the module's proto services; their operations are what Seal checks for a binding.
	HTTP []HTTPService
	// Errors appends the module's sentinel error → reason mappings to the kernel's group; nil when it has none. A
	// missing mapping turns the domain error into a 500, so a module with domain errors always sets it.
	Errors func(*sentinel.Group)
}

// Business is the business area as the kernel sees it: the business domains and the modules. di.go builds it once
// (newBusiness) and passes the same value to Kernel.Middleware and Kernel.NewHTTPServer; the registration test builds
// it with nil dependencies, since only names and declarations are read there.
type Business struct {
	// Domains names the business domains (perm.Group with an empty Module), each declared once here.
	Domains []perm.Group
	Modules []Module
}

// Register fills the permission registry: the kernel batch (the sys: domain is reserved for it), then the business
// domains and each module's declarations. Kernel.NewHTTPServer calls it before sealing; tests and the frontend
// permission-code generator call it with the same Business di.go builds.
func Register(b Business) {
	perm.MustRegisterGroups(sys.Groups)
	perm.MustRegisterKernel(sys.Perms, service.Bindings, sys.Resources)
	perm.MustRegisterGroups(b.Domains)
	for _, m := range b.Modules {
		perm.MustRegisterGroups(m.Groups)
		perm.MustRegister(m.Perms, m.Bindings, m.Resources)
	}
}

// errorSentinel is the kernel's error mappings with every module's appended on top.
func (b Business) errorSentinel() *sentinel.Group {
	g := service.NewErrorSentinel()
	for _, m := range b.Modules {
		if m.Errors != nil {
			m.Errors(g)
		}
	}
	return g
}

// httpServices lists the modules' HTTP services in module order, mounted after the kernel's.
func (b Business) httpServices() []HTTPService {
	var services []HTTPService
	for _, m := range b.Modules {
		services = append(services, m.HTTP...)
	}
	return services
}
